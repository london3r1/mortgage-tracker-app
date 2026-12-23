import { supabase } from '../lib/supabase';
import { Application, ApplicationHistory, ApplicationStatus, User } from '../types';

interface ProfileRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  contact_number: string | null;
  current_address: string | null;
  company_name: string | null;
  is_admin: boolean | null;
  is_team_manager: boolean | null;
  is_broker_admin: boolean | null;
}

type Role = 'CLIENT' | 'BROKER';

interface ApplicationRow {
  id: string;
  client_id: string;
  broker_id: string;
  client_name: string;
  client_email: string;
  client_contact_number: string;
  client_current_address: string;
  property_address: string;
  loan_amount: number | string;
  status: ApplicationStatus;
  mortgage_lender: string;
  interest_rate: number | string;
  interest_rate_expiry_date: string;
  solicitor_firm_name: string;
  solicitor_name: string;
  solicitor_contact_number: string;
  solicitor_email: string;
  notes: string | null;
}

interface HistoryRow {
  id: string;
  application_id: string;
  status: ApplicationStatus;
  date: string;
}

const toApplication = (row: ApplicationRow, history: ApplicationHistory[]): Application => ({
  id: row.id,
  clientId: row.client_id,
  brokerId: row.broker_id,
  clientName: row.client_name,
  clientEmail: row.client_email,
  clientContactNumber: row.client_contact_number,
  clientCurrentAddress: row.client_current_address,
  propertyAddress: row.property_address,
  loanAmount: Number(row.loan_amount),
  status: row.status,
  mortgageLender: row.mortgage_lender,
  interestRate: Number(row.interest_rate),
  interestRateExpiryDate: row.interest_rate_expiry_date,
  solicitor: {
    firmName: row.solicitor_firm_name,
    solicitorName: row.solicitor_name,
    contactNumber: row.solicitor_contact_number,
    email: row.solicitor_email,
  },
  history,
  notes: row.notes ?? '',
});

export async function fetchApplications(): Promise<Application[]> {
  const [appsResult, historyResult] = await Promise.all([
    supabase.from('applications').select('*').order('created_at'),
    supabase.from('application_history').select('*').order('date'),
  ]);
  if (appsResult.error) throw new Error(appsResult.error.message);
  if (historyResult.error) throw new Error(historyResult.error.message);

  const historyByApplication = new Map<string, ApplicationHistory[]>();
  for (const row of (historyResult.data ?? []) as HistoryRow[]) {
    const entries = historyByApplication.get(row.application_id) ?? [];
    entries.push({ status: row.status, date: row.date });
    historyByApplication.set(row.application_id, entries);
  }

  return ((appsResult.data ?? []) as ApplicationRow[]).map(row =>
    toApplication(row, historyByApplication.get(row.id) ?? []),
  );
}

export async function fetchProfiles(): Promise<User[]> {
  const { data, error } = await supabase.from('profiles').select('*').order('created_at');
  if (error) throw new Error(error.message);
  return ((data ?? []) as ProfileRow[]).map(row => ({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    contactNumber: row.contact_number ?? undefined,
    currentAddress: row.current_address ?? undefined,
    companyName: row.company_name ?? undefined,
    isAdmin: row.is_admin ?? false,
    isTeamManager: row.is_team_manager ?? false,
    isBrokerAdmin: row.is_broker_admin ?? false,
  }));
}

const applicationToRow = (app: Application) => ({
  client_id: app.clientId,
  broker_id: app.brokerId,
  client_name: app.clientName,
  client_email: app.clientEmail,
  client_contact_number: app.clientContactNumber,
  client_current_address: app.clientCurrentAddress,
  property_address: app.propertyAddress,
  loan_amount: app.loanAmount,
  status: app.status,
  mortgage_lender: app.mortgageLender,
  interest_rate: app.interestRate,
  interest_rate_expiry_date: app.interestRateExpiryDate,
  solicitor_firm_name: app.solicitor.firmName,
  solicitor_name: app.solicitor.solicitorName,
  solicitor_contact_number: app.solicitor.contactNumber,
  solicitor_email: app.solicitor.email,
  notes: app.notes ?? '',
});

export async function createApplication(app: Application): Promise<string> {
  const { data, error } = await supabase
    .from('applications')
    .insert(applicationToRow(app))
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  const id = (data as { id: string }).id;
  await insertHistoryEntries(id, app.history);
  return id;
}

export async function updateApplication(app: Application): Promise<void> {
  const { error } = await supabase
    .from('applications')
    .update(applicationToRow(app))
    .eq('id', app.id);
  if (error) throw new Error(error.message);
}

export async function deleteApplicationRow(id: string): Promise<void> {
  const { error } = await supabase.from('applications').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function insertHistoryEntries(applicationId: string, entries: ApplicationHistory[]): Promise<void> {
  if (entries.length === 0) return;
  const { error } = await supabase
    .from('application_history')
    .insert(entries.map(entry => ({
      application_id: applicationId,
      status: entry.status,
      date: entry.date,
    })));
  if (error) throw new Error(error.message);
}

async function callEdgeFunction<T>(name: string, body: unknown): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session?.access_token ?? import.meta.env.VITE_SUPABASE_ANON_KEY}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error((payload as { error?: string } | null)?.error ?? `Request failed (${response.status})`);
  }
  return payload as T;
}

export async function persistNewUser(user: User): Promise<{ id: string; temporaryPassword: string }> {
  return callEdgeFunction<{ id: string; temporaryPassword: string }>('create-user', {
    name: user.name,
    email: user.email,
    role: user.role,
    contactNumber: user.contactNumber ?? '',
    companyName: user.companyName ?? '',
    isTeamManager: !!user.isTeamManager,
    isBrokerAdmin: !!user.isBrokerAdmin,
  });
}

export async function persistProfileUpdate(user: User): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({
      name: user.name,
      contact_number: user.contactNumber ?? null,
      company_name: user.companyName ?? null,
      is_admin: !!user.isAdmin,
      is_team_manager: !!user.isTeamManager,
      is_broker_admin: !!user.isBrokerAdmin,
    })
    .eq('id', user.id);
  if (error) throw new Error(error.message);
}

export async function deleteBrokerAccount(userId: string): Promise<void> {
  await callEdgeFunction<{ success: boolean }>('delete-user', { userId });
}

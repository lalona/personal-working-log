"use server";

import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { formValues, type FormState } from "@/components/form/state";
import { clientInputSchema, parseForm, type ClientField } from "@/domain/forms";
import { createClient, setClientArchived, updateClient } from "@/server/clients";
import { requireOwnerSession } from "@/server/session";

const FIELDS = [
  "name",
  "reviewerName",
  "reviewerEmail",
  "rateUsd",
  "ivaPercent",
  "emailLanguage",
  "jiraBaseUrl",
] as const satisfies readonly ClientField[];

const clientId = z.uuid();

export async function createClientAction(
  _previous: FormState<ClientField>,
  formData: FormData,
): Promise<FormState<ClientField>> {
  await requireOwnerSession();
  const result = parseForm(clientInputSchema, formData);
  if (!result.ok) return { fieldErrors: result.fieldErrors, values: formValues(formData, FIELDS) };
  await createClient(result.data);
  redirect("/clientes");
}

export async function updateClientAction(
  id: string,
  _previous: FormState<ClientField>,
  formData: FormData,
): Promise<FormState<ClientField>> {
  await requireOwnerSession();
  const parsedId = clientId.safeParse(id);
  if (!parsedId.success) notFound();
  const result = parseForm(clientInputSchema, formData);
  if (!result.ok) return { fieldErrors: result.fieldErrors, values: formValues(formData, FIELDS) };
  const updated = await updateClient(parsedId.data, result.data);
  if (!updated) notFound();
  redirect("/clientes");
}

export async function setClientArchivedAction(formData: FormData): Promise<void> {
  await requireOwnerSession();
  const id = clientId.parse(formData.get("clientId"));
  const archived = formData.get("archived") === "true";
  await setClientArchived(id, archived);
  refresh();
}

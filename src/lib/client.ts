"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export async function request<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const headers = new Headers(init?.headers);
  let body = init?.body;
  if (init?.json !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.json);
  }
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers, body });
  } catch {
    throw new ApiError("Sem conexão com o servidor", 0);
  }
  if (res.status === 401 && !url.startsWith("/api/auth/login")) {
    window.location.href = "/login";
    throw new ApiError("Sessão expirada", 401);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Erro inesperado", res.status, data.fields);
  return data as T;
}

/** GET com recarga manual; ignora respostas antigas (corrida entre buscas). */
export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const id = ++seq.current;
    setLoading(true);
    try {
      const d = await request<T>(url);
      if (id === seq.current) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (id === seq.current) setError(e instanceof Error ? e.message : "Erro");
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, error, loading, reload: load };
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// Tipos compartilhados com a API
export type Subclass = "ATIRADOR" | "CACADOR" | "WARLOCK" | "CONJURADOR" | "BARBARO" | "CAVALEIRO";
export type AccountDTO = { id: string; memberId: string; number: number; label?: string | null };
export type CharacterDTO = { id: string; memberId: string; accountId: string; name: string; subclass: Subclass; heldItems?: { id: string; name: string }[] };
export type MemberDTO = { id: string; name: string; phone: string; notes: string | null; createdAt: string; accounts: AccountDTO[]; characters: CharacterDTO[] };
export type ItemDTO = {
  id: string;
  name: string;
  imageUrl: string | null;
  category: string | null;
  description: string | null;
  shareToken: string | null;
  level: number | null;
  nameIsAuto: boolean;
  classGroup: "GUERREIRO" | "ARQUEIRO" | "FEITICEIRO" | null;
  subclass: Subclass | null;
  status: "AVAILABLE" | "LOANED";
  loanedAt: string | null;
  currentCharacter: { id: string; name: string; subclass: Subclass; account: { number: number }; member: { id: string; name: string } } | null;
};
export type TransactionDTO = {
  id: string;
  type: "LOAN" | "RETURN";
  notes: string | null;
  createdAt: string;
  item: { id: string; name: string; imageUrl: string | null };
  character: { name: string; subclass: Subclass };
  member: { name: string };
};

export type CharacterListDTO = {
  id: string;
  name: string;
  subclass: Subclass;
  member: { id: string; name: string };
  account: { number: number };
  heldItems: { id: string; name: string }[];
};

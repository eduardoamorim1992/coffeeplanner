import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { onAuthStateChange: vi.fn() }, rpc: vi.fn() },
}));

import {
  extractInviteToken,
  inviteMessage,
  inviteUrl,
  isMissingFunction,
  mapContext,
  nomeEmpresaPadrao,
  temCobrancaManual,
  planLabel,
  rpcErrorMessage,
  trialDaysLeft,
  whatsappShareUrl,
} from "./organization";
import guardSql from "../../supabase/migrations/20261220120000_seguranca_papeis.sql?raw";

const TOKEN = "3f2a9c1e0b7d4e6f8a1b2c3d4e5f6a7b";

describe("isMissingFunction", () => {
  it("reconhece função que ainda não existe no banco", () => {
    expect(isMissingFunction({ code: "PGRST202", message: "x" })).toBe(true);
    expect(isMissingFunction({ code: "42883", message: "x" })).toBe(true);
    expect(isMissingFunction({ message: "Could not find the function public.my_context without parameters" })).toBe(true);
  });

  it("não confunde com outros erros", () => {
    expect(isMissingFunction(null)).toBe(false);
    expect(isMissingFunction({ code: "42501", message: "Apenas o administrador da empresa pode convidar." })).toBe(false);
  });
});

describe("rpcErrorMessage", () => {
  it("mostra a mensagem em português vinda do banco", () => {
    expect(rpcErrorMessage({ message: "Convite inválido ou expirado." }, "padrão")).toBe("Convite inválido ou expirado.");
  });

  it("esconde mensagens técnicas", () => {
    expect(rpcErrorMessage({ message: "TypeError: Failed to fetch" }, "padrão")).toBe("padrão");
    expect(rpcErrorMessage({ message: "permission denied for function create_invite" }, "padrão")).toBe("padrão");
    expect(rpcErrorMessage({ message: "" }, "padrão")).toBe("padrão");
    expect(rpcErrorMessage(null, "padrão")).toBe("padrão");
  });

  it("mostra na tela de admin cada recusa da migração de segurança", () => {
    const messages = [...guardSql.matchAll(/raise exception '([^']+)'/g)].map((m) => m[1]);
    expect(messages.length).toBeGreaterThanOrEqual(6);
    for (const msg of messages) {
      expect(rpcErrorMessage({ code: "42501", message: msg }, "padrão")).toBe(msg);
    }
  });

  it("esconde a recusa técnica do RLS", () => {
    expect(
      rpcErrorMessage({ code: "42501", message: 'new row violates row-level security policy for table "users"' }, "padrão"),
    ).toBe("padrão");
  });
});

describe("mapContext", () => {
  it("converte a resposta de my_context", () => {
    const ctx = mapContext({
      profile_id: "u1",
      role: "admin",
      is_platform_admin: true,
      organization: {
        id: "o1",
        nome: "Transportes Andrade",
        status: "ativa",
        plano: "teste",
        trial_ends_at: "2027-01-02T00:00:00Z",
        created_at: "2026-12-19T00:00:00Z",
      },
    });
    expect(ctx).toEqual({
      profileId: "u1",
      role: "admin",
      isPlatformAdmin: true,
      organization: {
        id: "o1",
        nome: "Transportes Andrade",
        status: "ativa",
        plano: "teste",
        trialEndsAt: "2027-01-02T00:00:00Z",
        createdAt: "2026-12-19T00:00:00Z",
        pagoAte: null,
        assinaturaStatus: null,
        temAssinatura: false,
      },
    });
  });

  it("traz os dados da assinatura", () => {
    const ctx = mapContext({
      profile_id: "u1",
      role: "admin",
      is_platform_admin: false,
      organization: {
        id: "o1",
        nome: "E",
        status: "ativa",
        plano: "cliente",
        pago_ate: "2027-01-25T23:59:59-03:00",
        assinatura_status: "atrasada",
        tem_assinatura: true,
      },
    });
    expect(ctx?.organization).toMatchObject({
      pagoAte: "2027-01-25T23:59:59-03:00",
      assinaturaStatus: "atrasada",
      temAssinatura: true,
    });
    const estranho = mapContext({
      profile_id: "u1",
      role: "admin",
      is_platform_admin: false,
      organization: { id: "o1", nome: "E", status: "ativa", plano: "cliente", assinatura_status: "outra" },
    });
    expect(estranho?.organization?.assinaturaStatus).toBeNull();
  });

  it("conta sem empresa e respostas vazias", () => {
    expect(mapContext({ profile_id: "u1", role: "assistente", is_platform_admin: false, organization: null })?.organization).toBeNull();
    expect(mapContext(null)).toBeNull();
    expect(mapContext("x")).toBeNull();
  });

  it("valores desconhecidos caem no padrão seguro", () => {
    const ctx = mapContext({ profile_id: "u1", role: "admin", is_platform_admin: "sim", organization: { id: "o", nome: "E", status: "?", plano: "?" } });
    expect(ctx?.isPlatformAdmin).toBe(false);
    expect(ctx?.organization?.status).toBe("ativa");
    expect(ctx?.organization?.plano).toBe("teste");
  });
});

describe("teste grátis", () => {
  const now = new Date("2026-12-19T12:00:00Z");

  it("conta os dias que faltam, arredondando para cima", () => {
    expect(trialDaysLeft({ plano: "teste", trialEndsAt: "2027-01-02T12:00:00Z" }, now)).toBe(14);
    expect(trialDaysLeft({ plano: "teste", trialEndsAt: "2026-12-20T00:00:00Z" }, now)).toBe(1);
    expect(trialDaysLeft({ plano: "teste", trialEndsAt: "2026-12-10T00:00:00Z" }, now)).toBe(0);
  });

  it("não se aplica a clientes", () => {
    expect(trialDaysLeft({ plano: "cliente", trialEndsAt: "2027-01-02T12:00:00Z" }, now)).toBeNull();
    expect(trialDaysLeft({ plano: "teste", trialEndsAt: null }, now)).toBeNull();
    expect(trialDaysLeft(null, now)).toBeNull();
  });

  it("descreve o plano", () => {
    expect(planLabel({ plano: "cliente", trialEndsAt: null }, now)).toBe("Cliente");
    expect(planLabel({ plano: "teste", trialEndsAt: "2027-01-02T12:00:00Z" }, now)).toBe("Teste grátis · 14 dias");
    expect(planLabel({ plano: "teste", trialEndsAt: "2026-12-20T00:00:00Z" }, now)).toBe("Teste grátis · 1 dia");
    expect(planLabel({ plano: "teste", trialEndsAt: "2026-12-10T00:00:00Z" }, now)).toBe("Teste encerrado");
    expect(planLabel({ plano: "teste", trialEndsAt: null }, now)).toBe("Teste grátis");
  });
});

describe("convites", () => {
  it("monta o link do convite", () => {
    expect(inviteUrl(TOKEN, "https://coffeplanner.online/")).toBe(`https://coffeplanner.online/cadastro?convite=${TOKEN}`);
  });

  it("aceita o link completo ou só o código", () => {
    expect(extractInviteToken(`https://coffeplanner.online/cadastro?convite=${TOKEN}`)).toBe(TOKEN);
    expect(extractInviteToken(`  ${TOKEN}  `)).toBe(TOKEN);
    expect(extractInviteToken(`coffeplanner.online/cadastro?convite=${TOKEN}`)).toBe(TOKEN);
  });

  it("recusa o que não é convite", () => {
    expect(extractInviteToken("")).toBeNull();
    expect(extractInviteToken("https://coffeplanner.online/login")).toBeNull();
    expect(extractInviteToken("abc")).toBeNull();
    expect(extractInviteToken("https://x.com/cadastro?convite=<script>")).toBeNull();
  });

  it("texto e link do WhatsApp", () => {
    const msg = inviteMessage("Transportes Andrade", "https://coffeplanner.online/cadastro?convite=abc");
    expect(msg).toContain("da Transportes Andrade");
    expect(msg).toContain("https://coffeplanner.online/cadastro?convite=abc");
    expect(whatsappShareUrl("a b&c")).toBe("https://wa.me/?text=a%20b%26c");
  });
});

describe("nomeEmpresaPadrao", () => {
  it("usa o primeiro nome da pessoa, com inicial maiúscula", () => {
    expect(nomeEmpresaPadrao("ana paula souza")).toBe("Empresa de Ana");
    expect(nomeEmpresaPadrao("  Bruno   Lima ")).toBe("Empresa de Bruno");
    expect(nomeEmpresaPadrao("élida")).toBe("Empresa de Élida");
  });

  it("sem nome, usa um nome genérico", () => {
    expect(nomeEmpresaPadrao("")).toBe("Minha empresa");
    expect(nomeEmpresaPadrao("   ")).toBe("Minha empresa");
  });

  it("respeita o limite de 120 caracteres do banco", () => {
    expect(nomeEmpresaPadrao("a".repeat(200)).length).toBe(120);
  });
});

describe("temCobrancaManual", () => {
  it("empresa isenta sem Asaas é cobrada à mão", () => {
    expect(temCobrancaManual({ plano: "cliente", temAssinatura: false })).toBe(true);
    expect(temCobrancaManual({ plano: "cliente" })).toBe(true);
  });

  it("empresa em teste ou pagando pelo Asaas não é", () => {
    expect(temCobrancaManual({ plano: "teste", temAssinatura: false })).toBe(false);
    expect(temCobrancaManual({ plano: "cliente", temAssinatura: true })).toBe(false);
    expect(temCobrancaManual(null)).toBe(false);
  });
});

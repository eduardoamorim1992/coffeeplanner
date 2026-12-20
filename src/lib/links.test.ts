import { describe, expect, it } from "vitest";
import { linkHost, linkTitle, normalizeUrl } from "./links";

describe("normalizeUrl", () => {
  it("completa o https quando falta", () => {
    expect(normalizeUrl("empresa.com.br")).toBe("https://empresa.com.br/");
    expect(normalizeUrl("  empresa.com.br/sistema?x=1 ")).toBe("https://empresa.com.br/sistema?x=1");
  });

  it("aceita endereço com porta sem esquema", () => {
    expect(normalizeUrl("sistema.empresa.com.br:8080/login")).toBe("https://sistema.empresa.com.br:8080/login");
    expect(normalizeUrl("localhost:3000")).toBe("https://localhost:3000/");
  });

  it("mantém http e https", () => {
    expect(normalizeUrl("http://intranet.local/a")).toBe("http://intranet.local/a");
    expect(normalizeUrl("HTTPS://Drive.Google.com/x")).toBe("https://drive.google.com/x");
  });

  it("recusa esquemas perigosos e endereços inválidos", () => {
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeUrl("data:text/html,oi")).toBeNull();
    expect(normalizeUrl("ftp://arquivos.empresa.com")).toBeNull();
    expect(normalizeUrl("sistema")).toBeNull();
    expect(normalizeUrl("minha empresa.com")).toBeNull();
    expect(normalizeUrl("")).toBeNull();
  });
});

describe("nome do link", () => {
  it("usa o nome do site quando o título fica vazio", () => {
    expect(linkHost("https://www.google.com/drive")).toBe("google.com");
    expect(linkTitle("  ", "https://www.google.com/drive")).toBe("google.com");
    expect(linkTitle(" Portal ", "https://portal.empresa.com")).toBe("Portal");
  });
});

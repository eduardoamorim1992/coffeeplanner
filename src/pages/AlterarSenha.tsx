import { useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { supabase } from "@/lib/supabase";
import { useNavigate } from "react-router-dom";
import { ActionButton } from "@/components/ui/ActionButton";

export default function AlterarSenha() {
  const [password, setPassword] = useState("");
  const navigate = useNavigate();

  async function alterarSenha() {

    if (password.length < 8) {
      alert("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }

    const { error } = await supabase.auth.updateUser({
      password: password,
    });

    if (error) {
      alert(error.message);
      return;
    }

    const { data } = await supabase.auth.getUser();

    await supabase
      .from("users_profile")
      .update({
        first_login: false,
      })
      .eq("uid", data.user?.id);

    alert("Senha alterada com sucesso!");

    navigate("/dashboard");
  }

  return (
    <AppShell crumbs={["Conta", "Alterar senha"]} maxWidth="max-w-md">
      <PageHeader title="Alterar senha" description="Use pelo menos 8 caracteres." />
      <form
        className="space-y-3 rounded-lg border border-border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void alterarSenha();
        }}
      >
        <label htmlFor="nova-senha" className="block text-sm font-medium">
          Nova senha
        </label>
        <input
          id="nova-senha"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
        />
        <ActionButton type="submit" variant="primary" size="md" className="w-full">
          Alterar senha
        </ActionButton>
      </form>
    </AppShell>
  );
}
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

vi.mock("@/lib/supabase", async () => ({ supabase: (await import("@/test/fakeDb")).db }));

import { CreatedBy } from "./CreatedBy";
import { setDirectory } from "@/lib/teamDirectory";

const ana = { id: "ana", nome: "Ana", role: "analista", pending: false };

beforeEach(() => {
  db.reset();
  db.tables.users = [{ id: "carla", nome: "Carla Mendes" }];
  setDirectory({ me: ana, people: [ana], isAdmin: false, isManager: false, monitoredIds: [] });
});

it("não diz nada quando foi a própria pessoa que criou, ou quando não se sabe quem foi", () => {
  const { container } = render(
    <>
      <CreatedBy task={{ user_id: "ana", criado_por: "ana" }} />
      <CreatedBy task={{ user_id: "ana", criado_por: null }} />
      <CreatedBy task={{}} />
    </>
  );
  expect(container).toBeEmptyDOMElement();
  expect(db.calls).toEqual([]);
});

it("busca o nome de quem não está na lista, uma vez só para todas as atividades", async () => {
  render(
    <>
      <CreatedBy task={{ user_id: "ana", criado_por: "carla" }} />
      <CreatedBy task={{ user_id: "ana", criado_por: "carla" }} />
      {/* Quem saiu do sistema fica sem nome. */}
      <CreatedBy task={{ user_id: "ana", criado_por: "saiu" }} />
    </>
  );
  await waitFor(() => expect(screen.getAllByText("Criada por Carla Mendes")).toHaveLength(2));
  expect(screen.getAllByText(/Criada por/)).toHaveLength(2);
  render(<CreatedBy task={{ user_id: "ana", criado_por: "saiu" }} />);
  expect(db.calls).toEqual(["select users"]);
});

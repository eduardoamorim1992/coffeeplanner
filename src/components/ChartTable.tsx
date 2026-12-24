/** Os números do gráfico em tabela, só para leitores de tela. */
export function ChartTable({ caption, rows }: { caption: string; rows: { label: string; done: number; pending: number }[] }) {
  const filled = rows.filter((r) => r.done + r.pending > 0);
  // Uma tabela não encolhe com "sr-only"; quem esconde é o div em volta.
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Período</th>
            <th scope="col">Concluídas</th>
            <th scope="col">Pendentes</th>
          </tr>
        </thead>
        <tbody>
          {filled.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{r.done}</td>
              <td>{r.pending}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

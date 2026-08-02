export function Footer({
  note,
  stampMain,
  stampSub,
}: {
  note: React.ReactNode;
  stampMain: string;
  stampSub: string;
}) {
  return (
    <footer className="foot">
      <div>{note}</div>
      <div className="stamp">
        <b>{stampMain}</b>
        {stampSub}
      </div>
    </footer>
  );
}

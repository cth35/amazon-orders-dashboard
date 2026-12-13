import { Link } from "react-router-dom";

export function EmptyState() {
  return (
    <div className="rounded-lg border border-dashed border-ink-700 p-10 text-center">
      <p className="font-display text-2xl text-paper">Le carnet est vide</p>
      <p className="mx-auto mt-3 max-w-md text-sm text-paper-dim">
        Importez l'archive .zip de votre demande de données Amazon pour voir apparaître vos statistiques.
      </p>
      <Link
        to="/import"
        className="mt-6 inline-flex items-center rounded-md border border-accent/50 px-4 py-2 text-sm text-accent transition-colors hover:bg-accent/10"
      >
        Importer mes données
      </Link>
    </div>
  );
}

export function LoadingState() {
  return <p className="text-sm text-paper-dim">Chargement des données…</p>;
}

export function ErrorState({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "Erreur inconnue";
  return (
    <div className="rounded-lg border border-rust/40 bg-rust/10 p-4 text-sm text-rust">
      Impossible de charger les données : {message}
    </div>
  );
}

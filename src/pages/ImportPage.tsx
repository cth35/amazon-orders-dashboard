import { useState, type DragEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { FileArchive, Upload } from "lucide-react";
import { api } from "../lib/api";
import { Card, PageTitle } from "../components/Card";
import { Ledger } from "../components/Ledger";
import { dateFr, num } from "../lib/format";

export default function ImportPage() {
  const queryClient = useQueryClient();
  const meta = useQuery({ queryKey: ["meta"], queryFn: api.meta });
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (f: File) => api.importZip(f),
    onSuccess: () => {
      queryClient.invalidateQueries();
    },
  });

  const restore = useMutation({
    mutationFn: (f: File) => api.restoreDb(f),
    onSuccess: () => {
      queryClient.invalidateQueries();
    },
  });

  const pick = (candidate: File | undefined) => {
    if (!candidate) return;
    if (!candidate.name.toLowerCase().endsWith(".zip")) {
      setPickError("Le fichier doit être une archive .zip.");
      return;
    }
    setPickError(null);
    setFile(candidate);
    mutation.reset();
  };

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files[0]);
  };

  const exportBackup = async () => {
    const bytes = await api.exportDb();
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/x-sqlite3" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `amazon-stats-${new Date().toISOString().slice(0, 10)}.sqlite`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const last = meta.data?.last_import ?? null;
  const result = mutation.data;
  const counts = result
    ? { orders: result.orders, returns: result.returns, refunds: result.refunds, warnings: result.warnings }
    : last
      ? {
          orders: last.orders_count,
          returns: last.returns_count,
          refunds: last.refunds_count,
          warnings: last.warnings ? last.warnings.split("\n").filter(Boolean) : [],
        }
      : null;

  const errorMessage = mutation.error instanceof Error ? mutation.error.message : null;

  return (
    <div className="space-y-6">
      <PageTitle
        title="Importer mes données"
        subtitle="Glissez l'archive de votre demande de données Amazon. Les données restent dans ce navigateur, et chaque import remplace les données précédentes."
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card
          title="Archive"
          subtitle="Demandez l'export de vos données depuis les paramètres de confidentialité de votre compte Amazon."
        >
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center transition-colors ${
              dragging ? "border-accent bg-accent/5" : "border-ink-700 hover:border-paper-dim"
            }`}
          >
            <input
              type="file"
              accept=".zip,application/zip"
              className="sr-only"
              onChange={(e) => pick(e.target.files?.[0])}
            />
            {file ? (
              <FileArchive className="h-7 w-7 text-accent" aria-hidden />
            ) : (
              <Upload className="h-7 w-7 text-paper-dim" aria-hidden />
            )}
            <span className="text-sm text-paper">
              {file ? file.name : "Déposez le fichier ici, ou cliquez pour le choisir"}
            </span>
            {file && <span className="text-xs text-paper-dim">{(file.size / 1024 / 1024).toFixed(1)} Mo</span>}
          </label>

          {pickError && <p className="mt-3 text-xs text-rust">{pickError}</p>}

          <button
            type="button"
            disabled={!file || mutation.isPending}
            onClick={() => file && mutation.mutate(file)}
            className="mt-4 w-full rounded bg-accent px-4 py-2 text-sm font-medium text-ink-950 transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {mutation.isPending ? "Import en cours…" : "Importer l'archive"}
          </button>

          {errorMessage && (
            <div className="mt-3 rounded border border-rust/40 bg-rust/10 p-3 text-xs text-rust">{errorMessage}</div>
          )}

          {result && (
            <div className="mt-3 rounded border border-sage/40 bg-sage/10 p-3 text-xs text-sage">
              Import terminé. Vos statistiques sont à jour.{" "}
              <Link to="/" className="underline underline-offset-4">
                Voir la vue d'ensemble
              </Link>
            </div>
          )}
        </Card>

        <Card
          title="Données actuelles"
          subtitle={last ? `Dernier import le ${dateFr(last.imported_at.slice(0, 10))}` : "Aucun import pour le moment"}
        >
          {counts ? (
            <>
              <Ledger
                cols={4}
                items={[
                  { label: "Commandes", value: num(counts.orders) },
                  { label: "Retours", value: num(counts.returns) },
                  { label: "Remboursements", value: num(counts.refunds) },
                ]}
              />
              {counts.warnings.length > 0 && (
                <div className="mt-4 space-y-1 rounded border border-accent/30 bg-accent/5 p-3 text-xs text-accent">
                  {counts.warnings.map((w) => (
                    <p key={w}>{w}</p>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-paper-dim">Importez une archive pour commencer.</p>
          )}
        </Card>
      </div>

      <Card
        title="Sauvegarde"
        subtitle="Les données sont conservées dans ce navigateur. Exportez-les pour les retrouver si le cache est vidé ou si vous changez d'appareil."
      >
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportBackup}
            className="rounded border border-ink-700 px-3 py-1.5 text-xs text-paper transition-colors hover:bg-ink-800"
          >
            Exporter la sauvegarde (.sqlite)
          </button>
          <label className="cursor-pointer rounded border border-ink-700 px-3 py-1.5 text-xs text-paper transition-colors hover:bg-ink-800">
            Restaurer une sauvegarde
            <input
              type="file"
              accept=".sqlite,.db"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) restore.mutate(f);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {restore.isPending && <p className="mt-3 text-xs text-paper-dim">Restauration en cours…</p>}
        {restore.error instanceof Error && (
          <p className="mt-3 text-xs text-rust">{restore.error.message}</p>
        )}
        {restore.isSuccess && <p className="mt-3 text-xs text-sage">Sauvegarde restaurée.</p>}
      </Card>
    </div>
  );
}

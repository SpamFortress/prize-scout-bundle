"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export function DeleteMyData({ onDeleted }: { onDeleted?: () => void }) {
  const [open, setOpen] = useState(false);
  const [owner, setOwner] = useState(false);
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function openDialog() {
    setMessage("");
    setTyped("");
    setOpen(true);
    try {
      const response = await fetch("/api/me");
      const body = (await response.json()) as { id?: string };
      setOwner(body.id === "owner");
    } catch {
      setOwner(false);
    }
  }

  async function remove() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/me/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: owner ? "DELETE" : "delete" }),
      });
      const body = (await response.json()) as { ok?: boolean; message?: string; owner?: boolean };
      if (response.status === 400 && body.owner) {
        setOwner(true);
        setMessage(body.message || "Type DELETE to remove the owner copy.");
        return;
      }
      if (!response.ok || !body.ok) {
        setMessage(body.message || "Deletion did not finish.");
        return;
      }
      setMessage("Deleted. The browser cookie was cleared. Remaining bonus searches are gone.");
      onDeleted?.();
      setOpen(false);
    } catch {
      setMessage("Deletion did not finish.");
    } finally {
      setBusy(false);
    }
  }

  const needsWord = owner && typed !== "DELETE";

  return (
    <section className="mt-8 rounded-2xl border border-[#dfe1e5] p-4">
      <h2 className="text-xl font-normal text-[#202124]">Delete my data</h2>
      <p className="mt-2 text-sm text-[#3c4043]">
        This removes the documents stored for this browser and clears the cookie. Donation amounts stay in the ledger without this browser attached. Remaining bonus searches are lost.
      </p>
      <Button type="button" variant="outline" className="mt-3 rounded-full" onClick={() => void openDialog()}>
        Delete my data
      </Button>
      {message ? <p className="mt-3 text-sm text-[#3c4043]">{message}</p> : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-white text-[#202124] sm:max-w-md" style={{ backgroundColor: "#ffffff", color: "#202124", opacity: 1 }}>
          <DialogTitle>Delete my data?</DialogTitle>
          <DialogDescription className="text-[#3c4043]">
            Usage, the search cache, saved items, entries, profile, add-on checks, and pairing are removed. Remaining bonus searches are lost. This cannot be undone.
          </DialogDescription>
          {owner ? (
            <label className="block text-sm">
              Type DELETE to confirm. This is the operator&apos;s copy on this computer.
              <Input
                aria-label="Type DELETE"
                className="mt-2 h-11 rounded-full px-4"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
              />
            </label>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-full" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" className="rounded-full" disabled={busy || needsWord} onClick={() => void remove()}>
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

import { useState, type FormEvent } from "react";
import { addDays, format, isToday, parseISO, subDays } from "date-fns";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  FileText,
  Loader2,
  Mail,
  NotebookPen,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { eventsBetween } from "@/api/calendar";
import {
  activityOf,
  addNote,
  modelById,
  notesOf,
  proposalsOf,
} from "@/api/customers";
import { useMeetingLogs } from "@/api/meetingLogs";
import { threadsOfClient } from "@/api/inbox";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { OUTCOME_LABEL } from "@/types/calendar";
import { PROPOSAL_STATUS_LABEL } from "@/types/engagement";
import type { ClientCtx } from "./Client360";
import { Empty, Section } from "./bits";
import { MeetingNotesSection } from "./MeetingNotes";

type Kind = "app" | "meeting" | "note" | "proposal" | "email";

interface Item {
  id: string;
  at: string;
  kind: Kind;
  title: string;
  detail?: string;
  tone?: "interest" | "risk";
  /** In-app link, e.g. the email thread in the Inbox */
  to?: string;
}

const KIND_ICON = {
  app: Smartphone,
  meeting: CalendarDays,
  note: NotebookPen,
  proposal: FileText,
  email: Mail,
};
const FILTERS: { id: "all" | Kind; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "app", label: "In the app" },
  { id: "meeting", label: "Meetings" },
  { id: "note", label: "Notes" },
  { id: "proposal", label: "Proposals" },
  { id: "email", label: "Emails" },
];

export function ActivityTab(ctx: ClientCtx) {
  const { client, now } = ctx;
  const { profile } = useAuth();
  const logs = useMeetingLogs();
  const [filter, setFilter] = useState<"all" | Kind>("all");
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [, setVersion] = useState(0);

  const items: Item[] = [
    ...activityOf(client.id).map<Item>((a) => ({
      id: a.id,
      at: a.at,
      kind: "app",
      title: a.text,
      tone: a.signal,
    })),
    ...eventsBetween(subDays(now, 90), addDays(now, 1))
      .filter((e) => e.clientId === client.id && parseISO(e.end) <= now)
      .map<Item>((e) => {
        const log = logs[e.id];
        return {
          id: e.id,
          at: e.start,
          kind: "meeting",
          title: `${e.title} (${e.mode === "in-person" ? "in person" : e.mode})`,
          detail: log
            ? `${OUTCOME_LABEL[log.outcome]}${log.notes ? `: ${log.notes}` : ""}`
            : "Not logged",
        };
      }),
    ...notesOf(client.id).map<Item>((n) => ({
      id: n.id,
      at: n.at,
      kind: "note",
      title: n.text,
      detail: `Note by ${n.by}`,
    })),
    ...proposalsOf(client.id).map<Item>((p) => ({
      id: p.id,
      at: p.createdAt,
      kind: "proposal",
      title: `${modelById(p.modelId)?.name} proposal ${p.ref}`,
      detail: PROPOSAL_STATUS_LABEL[p.status],
    })),
    ...threadsOfClient(client.id, now).map<Item>((t) => {
      const last = t.messages[t.messages.length - 1];
      const n = t.messages.length;
      return {
        id: t.id,
        at: last.at,
        kind: "email",
        title: `Email: ${t.subject}`,
        detail: `${last.outgoing ? "You wrote last" : `From ${last.from.name}`}${n > 1 ? ` · ${n} messages` : ""}`,
        to: `/inbox?thread=${t.id}`,
      };
    }),
  ]
    .filter((i) => filter === "all" || i.kind === filter)
    .sort((a, b) => b.at.localeCompare(a.at));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSaving(true);
    try {
      await addNote(client.id, text, profile.name);
      setText("");
      setVersion((v) => v + 1);
      toast.success("Note saved.");
    } catch {
      toast.error("Couldn’t save the note. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <MeetingNotesSection {...ctx} />
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <Section
          title="Timeline"
          description="What they did in the app, your meetings, notes, proposals and emails."
        >
          <div className="mb-3 flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={cn(
                  "h-7 rounded-full border px-3 text-xs",
                  filter === f.id
                    ? "border-brand-700 bg-brand-700 text-primary-foreground"
                    : "hover:bg-muted",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          {items.length === 0 ? (
            <Empty>Nothing here yet.</Empty>
          ) : (
            <ol className="space-y-0">
              {items.map((i, idx) => {
                const Icon = KIND_ICON[i.kind];
                const at = parseISO(i.at);
                return (
                  <li
                    key={i.id + i.kind}
                    className="relative flex gap-3 pb-4 last:pb-0"
                  >
                    {idx < items.length - 1 && (
                      <span
                        aria-hidden
                        className="absolute top-8 bottom-0 left-[15px] w-px bg-border"
                      />
                    )}
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground",
                        i.tone === "interest" &&
                          "bg-positive-100 text-positive-900",
                        i.tone === "risk" &&
                          "bg-negative-100 text-negative-800",
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 pt-1 text-sm">
                      <p>
                        {i.to ? (
                          <Link to={i.to} className="hover:underline">
                            {i.title}
                          </Link>
                        ) : (
                          i.title
                        )}
                      </p>
                      {i.detail && (
                        <p className="text-xs text-muted-foreground">
                          {i.detail}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {isToday(at)
                          ? `Today, ${format(at, "h:mm a")}`
                          : format(at, "d MMM yyyy, h:mm a")}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Section>

        <Section
          title="Add a note"
          description="Only you and your team see notes."
        >
          <form onSubmit={save} className="space-y-2">
            <Textarea
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What you discussed, what they care about, what to follow up on"
              aria-label="Note"
            />
            <Button type="submit" size="sm" disabled={!text.trim() || saving}>
              {saving && <Loader2 className="animate-spin" />}
              Save note
            </Button>
          </form>
        </Section>
      </div>
    </div>
  );
}

import * as Dialog from "@radix-ui/react-alert-dialog";
import { AlertTriangle, Info, Trash2 } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import "./confirmation.css";

type Request = {
  title: string;
  description: string;
  action: string;
  kind: "delete" | "warning" | "info";
};
type Ask = (request: Request) => Promise<boolean>;
const Context = createContext<Ask | null>(null);

export function useConfirmation() {
  const ask = useContext(Context);
  if (!ask) throw new Error("ConfirmationProvider is missing");
  return ask;
}

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const [open, setOpen] = useState(false);
  const pending = useRef<((approved: boolean) => void) | null>(null);
  const origin = useRef<HTMLElement | null>(null);

  const ask = useCallback<Ask>(options => new Promise(resolve => {
    if (pending.current) return resolve(false);
    origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pending.current = resolve;
    setRequest(options);
    setOpen(true);
  }), []);

  const finish = (approved: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    setOpen(false);
    resolve?.(approved);
  };
  useEffect(() => () => {
    pending.current?.(false);
    pending.current = null;
  }, []);

  const Icon = request?.kind === "delete" ? Trash2 : request?.kind === "warning" ? AlertTriangle : Info;
  return (
    <Context.Provider value={ask}>
      {children}
      <Dialog.Root open={open} onOpenChange={next => { if (!next) finish(false); }}>
        {request && <Dialog.Portal>
          <Dialog.Overlay className="confirm-shade" />
          <Dialog.Content className="confirm-panel" data-kind={request.kind}
            onCloseAutoFocus={event => {
              event.preventDefault();
              if (origin.current?.isConnected) origin.current.focus({ preventScroll: true });
            }}>
            <div className="confirm-icon"><Icon size={20} aria-hidden /></div>
            <Dialog.Title>{request.title}</Dialog.Title>
            <Dialog.Description>{request.description}</Dialog.Description>
            <div className="confirm-actions">
              <Dialog.Cancel type="button">Cancel</Dialog.Cancel>
              <Dialog.Action type="button" onClick={() => finish(true)}>{request.action}</Dialog.Action>
            </div>
          </Dialog.Content>
        </Dialog.Portal>}
      </Dialog.Root>
    </Context.Provider>
  );
}

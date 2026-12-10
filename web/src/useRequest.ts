import { useCallback, useEffect, useRef, useState } from "react";
import { takeFogReceipt, type Load } from "./api";

export function useRequest<T>() {
  const [load, setLoad] = useState<Load<T>>({ status: "idle" });
  const active = useRef<AbortController>(null);

  useEffect(() => () => active.current?.abort(), []);

  function reset() {
    active.current?.abort();
    active.current = null;
    setLoad({ status: "idle" });
  }

  const run = useCallback(async (request: (signal: AbortSignal) => Promise<T>) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoad({ status: "loading" });

    try {
      const value = await request(controller.signal);
      if (!controller.signal.aborted) {
        const execution = takeFogReceipt(controller.signal);
        setLoad(execution ? { status: "ready", value, execution } : { status: "ready", value });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setLoad({ status: "error", message: error instanceof Error ? error.message : "The request failed." });
      }
    } finally {
      if (active.current === controller) active.current = null;
    }
  }, []);

  return { load, run, reset };
}

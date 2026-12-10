import { useState, type FormEvent } from "react";
import { Card, Label, Radio, RadioGroup } from "@heroui/react";
import { makeMark, type MarkResult, type MarkTarget } from "./api";
import { CheckLayout } from "./ui/CheckLayout";
import { useRequest } from "./useRequest";

const targets = [
  { id: "listener", name: "Listener" },
  { id: "dsp", name: "Streaming service" },
  { id: "plant", name: "Pressing plant" },
] as const;

export function MarksScreen({ marks, onMark }: {
  marks: Partial<Record<MarkTarget, string>>;
  onMark: (target: MarkTarget, id: string) => void;
}) {
  const [target, setTarget] = useState<MarkTarget>("listener");
  const { load, run, reset } = useRequest<MarkResult>();
  const loading = load.status === "loading";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    void run(async (signal) => {
      const result = await makeMark(target, signal);
      if (!signal.aborted) onMark(result.target, result.markId);
      return result;
    });
  }

  return (
    <>
      <CheckLayout
        question="Who gets this copy?"
        description="Generate a sample tracking ID for a recipient. Embedding an ID in audio is a separate step."
        action="Generate copy ID"
        onSubmit={submit}
        load={load}
        answer="Copy ID created"
        detail={load.status === "ready" && <code>{load.value.markId}</code>}
        errorMessage={load.status === "error" ? load.message : undefined}
      >
        <RadioGroup className="recipients" value={target} isDisabled={loading}
          onChange={(value) => { setTarget(value as MarkTarget); reset(); }}>
          <Label>Recipient</Label>
          {targets.map(({ id, name }) => (
            <Radio key={id} value={id}>
              <Radio.Content>
                <Radio.Control><Radio.Indicator /></Radio.Control>
                {name}
              </Radio.Content>
            </Radio>
          ))}
        </RadioGroup>
      </CheckLayout>
      <Card className="desk-card mark-history" aria-labelledby="recent-marks">
        <h2 id="recent-marks">Latest ID for each recipient</h2>
        <dl>
          {targets.map(({ id, name }) => (
            <div key={id}>
              <dt>{name}</dt>
              <dd>{marks[id] ? <code>{marks[id]}</code> : <span>Not generated yet</span>}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </>
  );
}

import { ChevronRight } from "lucide-react";
import { useId } from "react";

export function CheckCard({ id, question, description }: {
  id: string;
  question: string;
  description?: string;
}) {
  const labelId = useId();
  const descriptionId = `${labelId}-description`;

  return (
    <a
      className="check-link"
      href={`#/jobs/${encodeURIComponent(id)}`}
      aria-labelledby={labelId}
      aria-describedby={description ? descriptionId : undefined}
    >
      <span className="directory-copy">
        <span className="directory-question" id={labelId}>{question}</span>
        {description && <span className="directory-description" id={descriptionId}>{description}</span>}
      </span>
      <ChevronRight size={17} aria-hidden="true" />
    </a>
  );
}

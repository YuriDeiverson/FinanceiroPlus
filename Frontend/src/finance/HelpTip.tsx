import { useId } from "react";
import { CircleHelp } from "lucide-react";
export default function HelpTip({ text }: { text: string }) {
  const id = useId();
  return (
    <span className="n-help">
      <button
        type="button"
        aria-label="Entender este valor"
        aria-describedby={id}
      >
        <CircleHelp size={16} />
      </button>
      <span id={id} role="tooltip">
        {text}
      </span>
    </span>
  );
}

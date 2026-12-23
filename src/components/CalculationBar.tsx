type CalculationBarProps = {
  onCalculate: () => void;
  disabled?: boolean;
  hint?: string;
  neutralHint?: boolean;
};

export default function CalculationBar({ onCalculate, disabled = false, hint = "", neutralHint = false }: CalculationBarProps) {
  return (
    <div className="calc-bar">
      <span className={`calc-hint ${neutralHint ? "calc-hint-neutral" : ""}`} role="status">{hint}</span>
      <button type="button" className="calc-btn" onClick={onCalculate} disabled={disabled}>Calculate</button>
    </div>
  );
}

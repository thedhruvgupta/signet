import { useId, type ReactNode } from "react";
import { Description, Label, ListBox, Select, Switch } from "@heroui/react";

export function CheckSwitch({ label, description, isSelected, onChange }: {
  label: string;
  description?: string;
  isSelected: boolean;
  onChange: (selected: boolean) => void;
}) {
  return (
    <Switch className="check-switch" isSelected={isSelected} onChange={onChange}>
      <Switch.Content>
        <Switch.Control><Switch.Thumb /></Switch.Control>
        <Label>{label}</Label>
      </Switch.Content>
      {description && <Description>{description}</Description>}
    </Switch>
  );
}

export function SampleSelect({ label, value, onChange, options, isDisabled }: {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ id: string; label: string }>;
  isDisabled?: boolean;
}) {
  const labelId = useId();
  return (
    <Select className="sample-select" value={value} isDisabled={isDisabled}
      onChange={(key) => { if (typeof key === "string") onChange(key); }}>
      <Label id={labelId}>{label}</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover className="sample-menu">
        <ListBox aria-labelledby={labelId}>
          {options.map((option) => (
            <ListBox.Item key={option.id} id={option.id} textValue={option.label}>
              {option.label}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

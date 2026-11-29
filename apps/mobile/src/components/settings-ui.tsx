import { useRef, useState, type ReactNode } from "react";
import { Switch, View } from "react-native";
import { useTheme } from "@/lib/theme";
import { Card, IconChip, Text, type SymbolName } from "./ui";

/** A titled card of rows, the iOS way. `aside` sits opposite the title; `footer` explains the group beneath it. */
export function Group({ title, aside, footer, children }: { title?: string; aside?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      {(title || aside) && (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 16, minHeight: 16 }}>
          <Text variant="label" muted>
            {title}
          </Text>
          {aside}
        </View>
      )}
      <Card>{children}</Card>
      {typeof footer === "string" ? (
        <Text variant="caption" muted style={{ paddingHorizontal: 16 }}>
          {footer}
        </Text>
      ) : (
        footer
      )}
    </View>
  );
}

/**
 * A row with a switch. A plain view rather than Row's pressable: nothing here
 * is tappable but the switch, and a pressable around it can swallow quick taps.
 */
export function ToggleRow({
  icon,
  tone,
  title,
  subtitle,
  subtitleLines,
  value,
  onChange,
  disabled,
}: {
  icon: SymbolName;
  tone?: Parameters<typeof IconChip>[0]["tone"];
  title: string;
  subtitle?: string;
  /** Reserve this many lines for a caption whose length changes with the switch, so the row keeps its height. */
  subtitleLines?: number;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, paddingHorizontal: 16 }}>
      <IconChip name={icon} size={30} {...(tone && { tone })} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text weight="medium">{title}</Text>
        {subtitle ? (
          <Text variant="caption" muted {...(subtitleLines && { numberOfLines: subtitleLines, style: { minHeight: 16 * subtitleLines } })}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: c.primary }} accessibilityLabel={title} />
    </View>
  );
}

/**
 * A value to show the moment it's chosen, ahead of the request that saves it.
 * A mutation's own pending state reaches the screen a tick after the tap, which
 * is long enough for a native switch to snap back and forth; this is set in the
 * tap itself. `show` returns the function to call once the real value has
 * caught up or the change failed; only the latest change's call counts.
 */
export function useOptimistic<T>(actual: T) {
  const [shown, setShown] = useState<{ value: T; id: number } | null>(null);
  const seq = useRef(0);
  return {
    value: shown ? shown.value : actual,
    show: (next: T) => {
      const id = ++seq.current;
      setShown({ value: next, id });
      return () => setShown((s) => (s?.id === id ? null : s));
    },
  };
}

import type { ReactNode } from "react";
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
export function ToggleRow({ icon, tone, title, subtitle, value, onChange, disabled }: { icon: SymbolName; tone?: Parameters<typeof IconChip>[0]["tone"]; title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, paddingHorizontal: 16 }}>
      <IconChip name={icon} size={30} {...(tone && { tone })} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text weight="medium">{title}</Text>
        {subtitle ? (
          <Text variant="caption" muted>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: c.primary }} accessibilityLabel={title} />
    </View>
  );
}

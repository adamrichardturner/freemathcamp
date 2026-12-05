import { requireOptionalNativeModule } from "expo";

type CrashDiagnosticsModule = {
  pending(): { id: string; json: string }[];
  remove(id: string): void;
};

/** The native MetricKit inbox (ios/CrashDiagnosticsModule.swift); null where it isn't built in (web, Expo Go). */
export const CrashDiagnostics = requireOptionalNativeModule<CrashDiagnosticsModule>("CrashDiagnostics");

import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ConnectionError } from "@/components/connection";
import { Button, IconChip, Text } from "@/components/ui";
import { api, errorMessage, unanswered, type SignedIn } from "@/lib/api";
import { widths } from "@/lib/layout";
import { useCompleteSignIn, useSession } from "@/lib/queries";
import { useTheme } from "@/lib/theme";

/**
 * Where the "Confirm email address" link in our email lands when the app is
 * installed: it confirms the address and signs in whoever opened it, as the
 * site's page does, then carries on into the app.
 */
export default function VerifyEmail() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { c } = useTheme();
  const { user } = useSession();
  const complete = useCompleteSignIn();
  const verify = useMutation({
    mutationFn: () => api.post<SignedIn>("/auth/verify-email", { token }),
    onSuccess: async (r) => {
      await complete(r);
      router.replace("/");
    },
  });
  // The link works once, so confirm exactly once.
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current || !token) return;
    sent.current = true;
    verify.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // A link that never reached us is still good: it can be tried again once there's a connection.
  // The learner does that themselves: the link works once, so it isn't sent again unasked.
  const offline = !!token && unanswered(verify.error);
  const failed = !token || verify.isError;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 20, width: "100%", maxWidth: widths.form + 48, alignSelf: "center" }}>
        {offline ? (
          <ConnectionError onRetry={() => verify.mutate()} auto={false} />
        ) : failed ? (
          <>
            <IconChip name="envelope.badge.fill" size={56} />
            <View style={{ gap: 8 }}>
              <Text variant="display">That link didn&apos;t work</Text>
              <Text muted>
                {user?.emailVerified
                  ? "Your email is already confirmed, so there's nothing more to do."
                  : `${token ? errorMessage(verify.error, "It may have expired or been used already.") : "The link is incomplete."} You can send a fresh one from the app.`}
              </Text>
            </View>
            <Button title="Continue" size="lg" onPress={() => router.replace("/")} />
          </>
        ) : (
          <View style={{ alignItems: "center", gap: 16 }}>
            <ActivityIndicator color={c.primary} />
            <Text muted>Confirming your email…</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

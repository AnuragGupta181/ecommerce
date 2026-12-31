import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AuthLayout, finishAuth } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useRegister, useSignupCode } from "@/hooks/use-auth";
import { errorMessage, fieldErrors } from "@/lib/api";
import { colors, fonts, spacing } from "@/lib/theme";

export default function SignupScreen() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", referralCode: "" });
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const code = useSignupCode();
  const register = useRegister();
  const error = sent ? (register.error ?? code.error) : code.error;
  const errors = fieldErrors(error);
  const formError = error && Object.keys(errors).length === 0 ? errorMessage(error) : null;
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));
  const ready = form.name.trim() && form.email.trim() && form.phone.trim() && form.password.length >= 8;
  const details = {
    name: form.name.trim(),
    email: form.email.trim(),
    phone: form.phone.trim(),
    password: form.password,
    referralCode: form.referralCode.trim() || undefined,
  };
  const sendCode = () => {
    register.reset();
    code.mutate(details, { onSuccess: () => setSent(true) });
  };

  if (sent) {
    return (
      <AuthLayout title="Verify your email" subtitle={`Enter the 6-digit code we emailed to ${details.email}. It can take a minute; check your spam folder too.`}>
        <Input label="Code" value={otp} onChangeText={setOtp} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} error={errors.otp} />
        {formError ? (
          <Text variant="small" color={colors.danger}>
            {formError}
          </Text>
        ) : null}
        <Button title="Create account" loading={register.isPending} disabled={otp.length !== 6 || code.isPending} onPress={() => register.mutate({ ...details, otp }, { onSuccess: finishAuth })} />
        <Button title="Send a new code" variant="ghost" loading={code.isPending} disabled={register.isPending} onPress={sendCode} />
        <Button
          title="Change my details"
          variant="ghost"
          disabled={register.isPending || code.isPending}
          onPress={() => {
            setOtp("");
            register.reset();
            setSent(false);
          }}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create account" subtitle="Shop from your neighbourhood store and earn coins on every order.">
      <Input label="Full name" value={form.name} onChangeText={set("name")} autoComplete="name" error={errors.name} />
      <Input label="Email" value={form.email} onChangeText={set("email")} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={errors.email} />
      <Input label="Phone" value={form.phone} onChangeText={set("phone")} keyboardType="phone-pad" autoComplete="tel" error={errors.phone} />
      <Input label="Password" value={form.password} onChangeText={set("password")} secureTextEntry hint="At least 8 characters" error={errors.password} />
      <Input
        label="Referral code (optional)"
        value={form.referralCode}
        onChangeText={(text) => set("referralCode")(text.toUpperCase())}
        autoCapitalize="characters"
        hint="Enter referral code, then open your box."
        error={errors.referralCode}
      />
      {formError ? (
        <Text variant="small" color={colors.danger}>
          {formError}
        </Text>
      ) : null}
      <Button
        title="Continue"
        loading={code.isPending}
        disabled={!ready}
        onPress={sendCode}
      />
      <View style={styles.switch}>
        <Text color={colors.ink500}>Already have an account?</Text>
        <Pressable hitSlop={8} onPress={() => router.replace("/login")}>
          <Text style={styles.bold}>Login</Text>
        </Pressable>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: fonts.bodyBold },
  switch: { flexDirection: "row", justifyContent: "center", gap: spacing.xs },
});

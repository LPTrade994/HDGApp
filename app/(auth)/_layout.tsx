import { Stack } from "expo-router";
import Colors from "@/constants/colors";

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: Colors.dark.background },
        headerTintColor: Colors.dark.text,
        headerTitleStyle: { fontFamily: 'Inter_600SemiBold' },
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: Colors.dark.background },
      }}
    >
      <Stack.Screen name="login" options={{ title: "Accedi" }} />
      <Stack.Screen name="register" options={{ title: "Registrati" }} />
    </Stack>
  );
}

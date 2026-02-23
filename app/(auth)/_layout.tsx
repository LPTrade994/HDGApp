import { Stack, router } from "expo-router";
import { Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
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
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen
        name="login"
        options={{
          title: "Accedi",
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={8}>
              <Ionicons name="close" size={24} color={Colors.dark.text} />
            </Pressable>
          ),
        }}
      />
      <Stack.Screen name="register" options={{ title: "Registrati" }} />
    </Stack>
  );
}

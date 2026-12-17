import { Stack } from "expo-router";
import { useEffect } from "react";
import { LogBox } from "react-native";

LogBox.ignoreAllLogs(true);

export default function Layout() {
  useEffect(() => {
    console.log("🚀 Root mounted");
  }, []);
  return <Stack screenOptions={{ headerShown: false }} />;
}
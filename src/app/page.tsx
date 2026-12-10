import { cookies } from "next/headers";
import { FootballKrillionShell } from "@/components/shell/FootballKrillionShell";
import {
  MOTION_COOKIE_NAME,
  THEME_COOKIE_NAME,
  resolveInitialMotionPreference,
  resolveInitialTheme,
} from "@/ui/theme";

export default async function HomePage() {
  const cookieStore = await cookies();
  const initialTheme = resolveInitialTheme(
    cookieStore.get(THEME_COOKIE_NAME)?.value
  );
  const initialMotionPreference = resolveInitialMotionPreference(
    cookieStore.get(MOTION_COOKIE_NAME)?.value
  );

  return (
    <FootballKrillionShell
      initialTheme={initialTheme}
      initialMotionPreference={initialMotionPreference}
    />
  );
}

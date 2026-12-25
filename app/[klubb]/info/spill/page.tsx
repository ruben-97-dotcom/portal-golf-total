import { GamePage } from "@/components/game/GamePage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq && c.course3d).map((c) => ({ klubb: c.slug }));

/** Banespillet: spill banen i 3D med egne lengder, eller kjør rundt i golfbil. Bare klubber som har banen i 3D. */
export default function Page() {
  return <GamePage />;
}

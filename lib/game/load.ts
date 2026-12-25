import { assetUrl } from "@/lib/assetUrl";
import { readCourse, type Course } from "@/lib/domain/course/course";

/** Henter banen fra public/bane3d. Pakkes ut på telefonen (cirka 1,4 MB i alt). */
export async function loadCourse(id: string): Promise<{ course: Course; images: Record<"ground" | "mask" | "around" | "trees", HTMLImageElement> }> {
  const root = `/bane3d/${id}`;
  const image = (src: string) =>
    new Promise<HTMLImageElement>((ok, fail) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => fail(new Error(src));
      img.src = assetUrl(src);
    });
  const [data, ground, mask, around, trees] = await Promise.all([bytes(`${root}/bane.bin`), image(groundUrl(id)), image(`${root}/maske.webp`), image(`${root}/rundt.webp`), image("/bane3d/traer.webp")]);
  return { course: readCourse(data), images: { ground, mask, around, trees } };
}
export const groundUrl = (id: string): string => `/bane3d/${id}/bakke.webp`;

async function bytes(path: string): Promise<ArrayBuffer> {
  const res = await fetch(assetUrl(path));
  if (!res.ok || !res.body) throw new Error(path);
  return new Response(res.body.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer();
}

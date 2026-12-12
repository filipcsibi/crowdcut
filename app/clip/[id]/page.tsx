import { ClipScreen } from "./ClipScreen";

export default async function ClipPage({ params }: PageProps<"/clip/[id]">) {
  const { id } = await params;
  return <ClipScreen id={id} />;
}

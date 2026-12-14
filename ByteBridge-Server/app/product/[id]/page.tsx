import Shop from "../../shop";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Shop initialId={id} />;
}

import { FulfillmentAction } from '../../components/FulfillmentAction';
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const params = await searchParams;
  return <FulfillmentAction token={params.token ?? ''} />;
}

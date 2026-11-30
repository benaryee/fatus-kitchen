import { CustomerAccount } from '@/components/CustomerAccount';
import { CurrentOrderStatus } from '@/components/CurrentOrderStatus';
import { GuestOrders } from '@/components/GuestOrders';
import { RegisteredOrders } from '@/components/RegisteredOrders';
export default function OrdersPage() {
  return (
    <>
      <section className="pageIntro">
        <p className="eyebrow">ORDER HISTORY</p>
        <h1>Track, cancel, pay a balance, or reorder</h1>
        <p>
          Fast reorder always uses current prices and reruns availability, tray, address, tax, shipping, tip,
          and $160 minimum checks.
        </p>
      </section>
      <CurrentOrderStatus />
      <CustomerAccount />
      <RegisteredOrders />
      <GuestOrders />
    </>
  );
}

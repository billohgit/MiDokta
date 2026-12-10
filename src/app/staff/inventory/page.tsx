import Link from "next/link";
import { Role } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { scopedPharmacy } from "@/lib/my-pharmacy";
import InventoryPage from "@/components/inventory/InventoryPage";

export const dynamic = "force-dynamic";

export default async function StaffInventoryPage() {
  const me = await requireUser(Role.PHARMACIST);
  const pharmacyId = await scopedPharmacy(me);

  // Stock belongs to a pharmacy, so it has to exist before anything goes on the shelf.
  if (!pharmacyId) {
    return (
      <section className="card empty-banner">
        <i className="fa-solid fa-store" />
        <h3>Set up your pharmacy first</h3>
        <p className="section-sub">Your stock list belongs to your pharmacy. Add its details, then add your medicines here.</p>
        <Link href="/staff/pharmacy" className="btn btn-primary">
          Set up My Pharmacy
        </Link>
      </section>
    );
  }

  return <InventoryPage canDelete={false} scope={{ pharmacyId }} />;
}

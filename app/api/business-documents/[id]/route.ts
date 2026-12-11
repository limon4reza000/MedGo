import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { deleteDocumentFile } from "@/lib/storage/documentStorage";

function ownsDocument(user: { pharmacyId?: string; companyId?: string; depotId?: string }, doc: { pharmacyId: string | null; companyId: string | null; depotId: string | null }) {
  if (doc.pharmacyId) return doc.pharmacyId === user.pharmacyId;
  if (doc.companyId) return doc.companyId === user.companyId;
  if (doc.depotId) return doc.depotId === user.depotId;
  return false;
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  return withRepositories(async (repos) => {
    const doc = await repos.businessDocuments.findById(params.id);
    if (!doc) {
      return NextResponse.json({ success: false, error: "Document not found." }, { status: 404 });
    }

    const authorized = isSuperAdmin(auth.user) || ownsDocument(auth.user, doc);
    if (!authorized) {
      return NextResponse.json({ success: false, error: "Access denied to this document." }, { status: 403 });
    }

    if (doc.status !== "PENDING" && !isSuperAdmin(auth.user)) {
      return NextResponse.json(
        { success: false, error: "Only pending documents can be removed by the submitting business." },
        { status: 409 }
      );
    }

    await repos.businessDocuments.delete(doc.id);
    await deleteDocumentFile(doc.storageKey);

    return NextResponse.json({ success: true });
  });
}

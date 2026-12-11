import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync, isSuperAdmin } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { readDocumentFile } from "@/lib/storage/documentStorage";

function ownsDocument(user: { pharmacyId?: string; companyId?: string; depotId?: string }, doc: { pharmacyId: string | null; companyId: string | null; depotId: string | null }) {
  if (doc.pharmacyId) return doc.pharmacyId === user.pharmacyId;
  if (doc.companyId) return doc.companyId === user.companyId;
  if (doc.depotId) return doc.depotId === user.depotId;
  return false;
}

/**
 * The only route that ever serves a business document's bytes. Documents
 * are stored outside public/ specifically so they are unreachable except
 * through this authenticated, ownership-checked stream.
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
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

    const buffer = await readDocumentFile(doc.storageKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `inline; filename="${encodeURIComponent(doc.originalFileName)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  });
}

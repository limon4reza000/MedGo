import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUserAsync } from "@/lib/auth/asyncGuards";
import { withRepositories } from "@/lib/db/withRepositories";
import { storeDocumentFile, UnsupportedFileTypeError, FileTooLargeError, MAX_FILE_SIZE_BYTES } from "@/lib/storage/documentStorage";

const ALLOWED_TYPES = ["TRADE_LICENSE", "TIN_CERTIFICATE", "DRUG_LICENSE", "OTHER"];

export async function POST(req: NextRequest) {
  const auth = await requireAuthenticatedUserAsync(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const { pharmacyId, companyId, depotId } = auth.user;
  if (!pharmacyId && !companyId && !depotId) {
    return NextResponse.json(
      { success: false, error: "This account is not associated with any business entity." },
      { status: 403 }
    );
  }

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ success: false, error: "Expected multipart/form-data with a 'file' field." }, { status: 400 });
  }

  const file = form.get("file");
  const type = String(form.get("type") || "");
  const documentNumber = form.get("documentNumber") ? String(form.get("documentNumber")) : undefined;

  if (!(file instanceof File)) {
    return NextResponse.json({ success: false, error: "A file is required." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.includes(type)) {
    return NextResponse.json({ success: false, error: `Document type must be one of: ${ALLOWED_TYPES.join(", ")}` }, { status: 400 });
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json({ success: false, error: "File exceeds the 5MB size limit." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const { storageKey, mimeType } = await storeDocumentFile(buffer);

    return withRepositories(async (repos) => {
      const document = await repos.businessDocuments.create({
        pharmacyId: pharmacyId || null,
        companyId: companyId || null,
        depotId: depotId || null,
        type: type as any,
        documentNumber,
        storageKey,
        originalFileName: file.name,
        mimeType,
        fileSizeBytes: buffer.byteLength,
      });
      return NextResponse.json({ success: true, document }, { status: 201 });
    });
  } catch (err) {
    if (err instanceof UnsupportedFileTypeError || err instanceof FileTooLargeError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    throw err;
  }
}

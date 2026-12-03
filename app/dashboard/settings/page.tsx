import { readFee } from "@/app/apply/membership-fees";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import SettingsCategoryClient from "./SettingsCategoryClient";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { getAuthUser } from "@/lib/auth";
import { canManageSettings } from "@/lib/roles";
import { redirect } from "next/navigation";

async function requireSettingsAccess() {
    "use server";

    const user = await getAuthUser();

    if (!user || !canManageSettings(user.adminRole)) {
        throw new Error("Unauthorized");
    }

    return user;
}

function uploadsRoot() {
    return process.env.UPLOADS_DIR || "/home/ahpk/uploads";
}

async function uploadSignature(file: File) {
    "use server";

    if (!file || file.size === 0) return "";

    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
        throw new Error("Only PNG, JPG or WEBP signature images are allowed.");
    }

    const maxSize = 5 * 1024 * 1024;

    if (file.size > maxSize) {
        throw new Error("Signature image must be less than 5MB.");
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const extMap: Record<string, string> = {
        "image/jpeg": "jpg",
        "image/jpg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    };

    const ext = extMap[file.type] || "png";
    const fileName = `${crypto.randomUUID()}.${ext}`;

    const uploadDir = path.join(uploadsRoot(), "signatures");
    await mkdir(uploadDir, { recursive: true });

    await writeFile(path.join(uploadDir, fileName), buffer);

    return `/uploads/signatures/${fileName}`;
}

async function saveSystemSettings(formData: FormData) {
    "use server";

    await requireSettingsAccess();

    const adminOtpEnabled = formData.get("adminOtpEnabled") === "on";

    await prisma.systemSetting.upsert({
        where: { id: "main" },
        update: {
            adminOtpEnabled,
        },
        create: {
            id: "main",
            adminOtpEnabled,
        },
    });

    revalidatePath("/dashboard/settings");
    revalidatePath("/apply");
}

async function saveCertificateSettings(formData: FormData) {
    "use server";

    await requireSettingsAccess();

    const existing = await prisma.certificateSetting.upsert({
        where: { id: "main" },
        update: {},
        create: { id: "main" },
    });

    const chairpersonName = String(formData.get("chairpersonName") || "").trim();
    const secretaryName = String(formData.get("secretaryName") || "").trim();

    let chairpersonSignature = existing.chairpersonSignature || "";
    let secretarySignature = existing.secretarySignature || "";

    const chairFile = formData.get("chairpersonSignature") as File | null;
    const secretaryFile = formData.get("secretarySignature") as File | null;

    if (chairFile && chairFile.size > 0) {
        chairpersonSignature = await uploadSignature(chairFile);
    }

    if (secretaryFile && secretaryFile.size > 0) {
        secretarySignature = await uploadSignature(secretaryFile);
    }

    await prisma.certificateSetting.update({
        where: { id: "main" },
        data: {
            chairpersonName,
            secretaryName,
            chairpersonSignature,
            secretarySignature,
        },
    });

    revalidatePath("/dashboard/settings");
    revalidatePath("/apply");
}

async function addCategory(formData: FormData) {
    "use server";

    await requireSettingsAccess();

    await prisma.membershipCategory.create({
        data: {
            name: String(formData.get("name") || "").trim(),
            description: String(formData.get("description") || "").trim(),
            annualFee: readFee(formData, "annualFee"),
            registrationFee: readFee(formData, "registrationFee"),
            active: true,
        },
    });

    revalidatePath("/dashboard/settings");
    revalidatePath("/apply");
}

async function updateCategory(formData: FormData) {
    "use server";

    await requireSettingsAccess();

    await prisma.membershipCategory.update({
        where: { id: String(formData.get("id")) },
        data: {
            name: String(formData.get("name") || "").trim(),
            description: String(formData.get("description") || "").trim(),
            annualFee: readFee(formData, "annualFee"),
            registrationFee: readFee(formData, "registrationFee"),
        },
    });

    revalidatePath("/dashboard/settings");
    revalidatePath("/apply");
}

async function toggleCategory(formData: FormData) {
    "use server";

    await requireSettingsAccess();

    const id = String(formData.get("id"));
    const active = String(formData.get("active")) === "true";

    await prisma.membershipCategory.update({
        where: { id },
        data: { active: !active },
    });

    revalidatePath("/dashboard/settings");
    revalidatePath("/apply");
}

async function deleteCategory(formData: FormData) {
    "use server";

    await requireSettingsAccess();

    const id = String(formData.get("id"));

    const used = await prisma.membershipCategory.findUnique({
        where: { id },
        select: {
            _count: {
                select: {
                    members: true,
                    applications: true,
                },
            },
        },
    });

    if (used && (used._count.members > 0 || used._count.applications > 0)) {
        await prisma.membershipCategory.update({
            where: { id },
            data: { active: false },
        });
    } else {
        await prisma.membershipCategory.delete({ where: { id } });
    }

    revalidatePath("/dashboard/settings");
    revalidatePath("/apply");
}

export default async function SettingsPage() {
    const user = await getAuthUser();

    if (!user || !canManageSettings(user.adminRole)) {
        redirect("/dashboard");
    }

    const categories = await prisma.membershipCategory.findMany({
        orderBy: { annualFee: "asc" },
    });

    const certificateSettings = await prisma.certificateSetting.upsert({
        where: { id: "main" },
        update: {},
        create: { id: "main" },
    });

    const systemSettings = await prisma.systemSetting.upsert({
        where: { id: "main" },
        update: {},
        create: { id: "main" },
    });

    return (
        <SettingsCategoryClient
            categories={categories}
            certificateSettings={certificateSettings}
            systemSettings={systemSettings}
            addCategory={addCategory}
            updateCategory={updateCategory}
            toggleCategory={toggleCategory}
            deleteCategory={deleteCategory}
            saveCertificateSettings={saveCertificateSettings}
            saveSystemSettings={saveSystemSettings}
        />
    );
}
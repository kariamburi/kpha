"use server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/roles";
import { revalidatePath } from "next/cache";
export async function changeArchive(kind: "application" | "member", id: string, operation: "archive" | "restore" | "delete", confirmation: string) {
    const actor = await getAuthUser();
    if (!actor || !isSuperAdmin(actor.adminRole)) return {ok:false,error:"Super Admin permission required."};
    if (!["application","member"].includes(kind) || !["archive","restore","delete"].includes(operation) || !id) return {ok:false,error:"Invalid request."};
    if (operation === "delete" && confirmation !== "DELETE") return {ok:false,error:"Type DELETE to confirm."};
    try {
      await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(620261203)`;
        if (kind === "application") {
          const a = await tx.membershipApplication.findUnique({where:{id}});
          if (!a) throw new Error("Application not found.");
          if (operation === "archive") {
            if (a.archivedAt) throw new Error("Already archived.");
            if (a.paymentReference && a.paymentStatus !== "PAID") throw new Error("A payment reference exists. Reconcile the transaction before archiving.");
            if (a.paymentStatus === "PAID" && a.status !== "APPROVED") throw new Error("Activate or reconcile this paid application first.");
            await tx.membershipApplication.update({where:{id,archivedAt:null},data:{archivedAt:new Date(),archivedBy:actor.id}});
          } else if (operation === "restore") {
            if (!a.archivedAt) throw new Error("Record is not archived.");
            await tx.membershipApplication.update({where:{id},data:{archivedAt:null,archivedBy:null}});
          } else {
            if (!a.archivedAt || a.paymentReference || a.paymentStatus === "PAID" || a.status === "APPROVED" || a.activatedMemberId || a.userId) throw new Error("Only archived applications without payment or membership links may be permanently deleted.");
            await tx.membershipApplication.delete({where:{id,archivedAt:{not:null}}});
          }
        } else {
          const m = await tx.member.findUnique({where:{id},include:{_count:{select:{payments:true,certificates:true,eventRegistrations:true}}}});
          if (!m) throw new Error("Member not found.");
          if (m.adminRole || m.id === actor.id) throw new Error("Administrator accounts cannot be archived or deleted here.");
          if (operation === "archive") {
            if (m.archivedAt) throw new Error("Already archived.");
            await tx.member.update({where:{id,archivedAt:null},data:{archivedAt:new Date(),archivedBy:actor.id}});
            await tx.memberLoginOtp.updateMany({where:{memberId:id,used:false},data:{used:true}});
          } else if (operation === "restore") {
            if (!m.archivedAt) throw new Error("Record is not archived.");
            await tx.member.update({where:{id},data:{archivedAt:null,archivedBy:null}});
          } else {
            const linked = await tx.membershipApplication.findFirst({where:{OR:[{activatedMemberId:id},...(m.email?[{email:{equals:m.email,mode:"insensitive" as const}}]:[])]},select:{id:true}});
            if (!m.archivedAt || m.userId || linked || m._count.payments || m._count.certificates || m._count.eventRegistrations) throw new Error("Member has linked history. Keep this record archived.");
            await tx.memberLoginOtp.deleteMany({where:{memberId:id}});
            await tx.member.delete({where:{id,archivedAt:{not:null}}});
          }
        }
        await tx.auditLog.create({data:{userId:actor.id,action:operation === "delete"?"PERMANENT_DELETE":operation.toUpperCase(),entityType:kind === "member"?"Member":"MembershipApplication",entityId:id}});
      });
      for (const p of ["/dashboard","/dashboard/applications","/dashboard/members","/dashboard/applications/archived","/dashboard/members/archived","/directory"]) revalidatePath(p);
      return {ok:true};
    } catch(error) { console.error("ARCHIVE_OPERATION",error); return {ok:false,error:error instanceof Error && !("code" in error) && !error.message.includes("Invalid `prisma")?error.message:"Operation failed. No changes were committed."}; }
}

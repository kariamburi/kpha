import Link from "next/link";
import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 10;

function formatDate(date: Date) {
    return date.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    });
}

function daysUntil(date: Date) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const target = new Date(date);
    target.setHours(0, 0, 0, 0);

    return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export default async function ExpiringMembersPage({
    searchParams,
}: {
    searchParams?: Promise<{
        q?: string;
        category?: string;
        page?: string;
    }>;
}) {
    const params = await searchParams;

    const q = String(params?.q || "").trim();
    const category = String(params?.category || "").trim();
    const currentPage = Math.max(Number(params?.page || 1), 1);

    const today = new Date();
    const in30Days = new Date();
    in30Days.setDate(today.getDate() + 30);

    const categories = await prisma.membershipCategory.findMany({
        orderBy: { name: "asc" },
    });

    const members = await prisma.member.findMany({
        where: {
            archivedAt: null,
            status: "ACTIVE",
            expiryDate: {
                gte: today,
                lte: in30Days,
            },
            ...(category ? { categoryId: category } : {}),
            ...(q
                ? {
                    OR: [
                        { fullName: { contains: q, mode: "insensitive" } },
                        { email: { contains: q, mode: "insensitive" } },
                        { phone: { contains: q, mode: "insensitive" } },
                        { memberNumber: { contains: q, mode: "insensitive" } },
                    ],
                }
                : {}),
        },
        include: {
            category: true,
        },
        orderBy: {
            expiryDate: "asc",
        },
    });

    const totalMembers = members.length;
    const expiring7Days = members.filter((m) => daysUntil(m.expiryDate) <= 7).length;
    const expiring14Days = members.filter((m) => daysUntil(m.expiryDate) <= 14).length;
    const expiring30Days = members.length;

    const totalPages = Math.max(Math.ceil(totalMembers / PAGE_SIZE), 1);
    const safePage = Math.min(currentPage, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    const paginatedMembers = members.slice(start, start + PAGE_SIZE);

    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (category) query.set("category", category);

    const prevQuery = new URLSearchParams(query);
    prevQuery.set("page", String(Math.max(safePage - 1, 1)));

    const nextQuery = new URLSearchParams(query);
    nextQuery.set("page", String(Math.min(safePage + 1, totalPages)));

    return (
        <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
                <p className="text-sm font-black text-slate-500">
                    AHPK Renewals
                </p>

                <div className="mt-1 flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                        <h1 className="text-3xl font-black text-slate-950">
                            Expiring Members
                        </h1>

                        <p className="mt-2 text-sm font-semibold text-slate-500">
                            Members whose subscriptions expire within the next 30 days.
                        </p>
                    </div>

                    <Link
                        href="/dashboard"
                        className="rounded-2xl border border-slate-300 bg-white px-5 py-3 text-sm font-black text-slate-800 transition hover:bg-slate-50"
                    >
                        ← Dashboard
                    </Link>
                </div>
            </div>

            <form
                action="/dashboard/expiring-members"
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
                <div className="mb-4 border-b border-slate-300 bg-slate-100 px-4 py-2 text-sm font-black text-slate-800">
                    Search Expiring Members
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_220px_auto]">
                    <input
                        name="q"
                        defaultValue={q}
                        placeholder="Search name, email, phone or member no."
                        className="h-10 min-w-0 rounded-md border border-slate-300 px-3 text-sm outline-none transition focus:border-[#C1121F] focus:ring-2 focus:ring-red-100"
                    />

                    <select
                        name="category"
                        defaultValue={category}
                        className="h-10 min-w-0 rounded-md border border-slate-300 px-3 text-sm outline-none transition focus:border-[#C1121F] focus:ring-2 focus:ring-red-100"
                    >
                        <option value="">All Categories</option>
                        {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                                {cat.name}
                            </option>
                        ))}
                    </select>

                    <div className="flex gap-2">
                        <button className="h-10  cursor-pointer rounded-md bg-[#111111] px-5 text-sm font-black text-white transition hover:bg-black">
                            Search
                        </button>

                        <Link
                            href="/dashboard/expiring-members"
                            className="flex h-10 items-center rounded-md border border-slate-300 px-5 text-sm font-black text-slate-800 transition hover:bg-slate-50"
                        >
                            Reset
                        </Link>
                    </div>
                </div>
            </form>
            <div className="grid gap-4 md:grid-cols-3">
                <StatCard
                    title="Expiring in 7 Days"
                    value={expiring7Days.toString()}
                    tone="red"
                />

                <StatCard
                    title="Expiring in 14 Days"
                    value={expiring14Days.toString()}
                    tone="amber"
                />

                <StatCard
                    title="Expiring in 30 Days"
                    value={expiring30Days.toString()}
                    tone="blue"
                />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
                    <div>
                        <h2 className="text-xl font-black text-slate-950">
                            Renewal Follow-up List
                        </h2>

                        <p className="mt-1 text-sm font-semibold text-slate-500">
                            Total {totalMembers} member{totalMembers === 1 ? "" : "s"} • Page {safePage} of {totalPages}
                        </p>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[950px] border-collapse text-[12px]">
                        <thead>
                            <tr className="bg-slate-100 text-slate-900">
                                <Th>Member</Th>
                                <Th>Member No.</Th>
                                <Th>Category</Th>
                                <Th>Phone</Th>
                                <Th>Email</Th>
                                <Th>Expiry</Th>
                                <Th>Days Left</Th>
                                <th className="px-2 py-2 text-left font-bold">Action</th>
                            </tr>
                        </thead>

                        <tbody>
                            {paginatedMembers.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={8}
                                        className="px-5 py-8 text-center text-slate-500"
                                    >
                                        No members expiring within 30 days.
                                    </td>
                                </tr>
                            ) : (
                                paginatedMembers.map((member) => {
                                    const days = daysUntil(member.expiryDate);

                                    return (
                                        <tr
                                            key={member.id}
                                            className="border-b hover:bg-slate-50"
                                        >
                                            <td className="px-2 py-2">
                                                <p className="font-semibold text-slate-900">
                                                    {member.fullName || "Member"}
                                                </p>
                                                <p className="text-[11px] text-slate-500">
                                                    {member.email || "-"}
                                                </p>
                                            </td>

                                            <td className="whitespace-nowrap px-2 py-2 text-slate-700">
                                                {member.memberNumber}
                                            </td>

                                            <td className="whitespace-nowrap px-2 py-2 text-slate-700">
                                                {member.category.name}
                                            </td>

                                            <td className="whitespace-nowrap px-2 py-2 text-slate-600">
                                                {member.phone || "-"}
                                            </td>

                                            <td className="whitespace-nowrap px-2 py-2 text-slate-600">
                                                {member.email || "-"}
                                            </td>

                                            <td className="whitespace-nowrap px-2 py-2 text-slate-600">
                                                {formatDate(member.expiryDate)}
                                            </td>

                                            <td className="whitespace-nowrap px-2 py-2">
                                                <DaysBadge days={days} />
                                            </td>

                                            <td className="whitespace-nowrap px-2 py-2">
                                                <Link
                                                    href={`/dashboard/members/${member.id}`}
                                                    className="rounded bg-red-50 px-3 py-1.5 text-[12px] font-bold text-[#C1121F] transition hover:bg-[#C1121F] hover:text-white"
                                                >
                                                    View
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t pt-4 text-sm">
                    <span className="text-slate-600">
                        Total {totalMembers} • Page {safePage} of {totalPages}
                    </span>

                    <Link
                        href={`/dashboard/expiring-members?${prevQuery.toString()}`}
                        className={`rounded border px-3 py-1.5 font-semibold ${safePage === 1 ? "pointer-events-none opacity-40" : ""
                            }`}
                    >
                        Prev
                    </Link>

                    <span className="rounded bg-[#111111] px-3 py-1.5 font-bold text-white">
                        {safePage}
                    </span>

                    <Link
                        href={`/dashboard/expiring-members?${nextQuery.toString()}`}
                        className={`rounded border px-3 py-1.5 font-semibold ${safePage === totalPages
                            ? "pointer-events-none opacity-40"
                            : ""
                            }`}
                    >
                        Next
                    </Link>
                </div>
            </div>
        </div>
    );
}

function StatCard({
    title,
    value,
    tone,
}: {
    title: string;
    value: string;
    tone: "blue" | "green" | "amber" | "red";
}) {
    const styles = {
        blue: {
            backgroundColor: "#EEF6FF",
            borderColor: "#C7E0FF",
            color: "#2563EB",
        },
        green: {
            backgroundColor: "#F0FDF4",
            borderColor: "#BBF7D0",
            color: "#15803D",
        },
        amber: {
            backgroundColor: "#FFF8E6",
            borderColor: "#FCD34D",
            color: "#B45309",
        },
        red: {
            backgroundColor: "#FEF2F2",
            borderColor: "#FECACA",
            color: "#B91C1C",
        },
    };

    return (
        <div style={styles[tone]} className="rounded-2xl border p-5 shadow-sm">
            <p className="text-sm font-semibold opacity-80">{title}</p>
            <h2 className="mt-2 text-2xl font-black">{value}</h2>
        </div>
    );
}

function Th({ children }: { children: React.ReactNode }) {
    return (
        <th className="border-r border-slate-200 px-2 py-2 text-left font-bold">
            {children}
        </th>
    );
}

function DaysBadge({ days }: { days: number }) {
    const cls =
        days <= 7
            ? "bg-red-50 text-red-700"
            : days <= 14
                ? "bg-amber-50 text-amber-700"
                : "bg-green-50 text-green-700";

    return (
        <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${cls}`}>
            {days} day{days === 1 ? "" : "s"}
        </span>
    );
}
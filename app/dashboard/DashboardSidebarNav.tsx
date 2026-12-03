"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Role = "SUPER_ADMIN" | "ADMIN" | "FINANCE" | "MEMBER";

type MenuItem = {
    title: string;
    href: string;
    icon: string;
    roles?: Role[];
    children?: MenuItem[];
};

const menu: MenuItem[] = [
    {
        title: "Dashboard",
        href: "/dashboard",
        icon: "▣",
        roles: ["SUPER_ADMIN", "ADMIN", "FINANCE"],
    },
    {
        title: "Members",
        href: "/dashboard/members",
        icon: "☷",
        roles: ["SUPER_ADMIN", "ADMIN"],
    },
    {
        title: "Applications",
        href: "/dashboard/applications",
        icon: "◉",
        roles: ["SUPER_ADMIN", "ADMIN"],
    },
    {
        title: "Payments",
        href: "/dashboard/payments",
        icon: "⇄",
        roles: ["SUPER_ADMIN", "FINANCE"],
    },
    {
        title: "Certificates",
        href: "/dashboard/certificates",
        icon: "▤",
        roles: ["SUPER_ADMIN", "ADMIN"],
    },
    {
        title: "Expiring",
        href: "/dashboard/expiring-members",
        icon: "!",
        roles: ["SUPER_ADMIN", "ADMIN"],
    },
    {
        title: "Website",
        href: "/dashboard/website",
        icon: "◫",
        roles: ["SUPER_ADMIN", "ADMIN"],
        children: [
            { title: "Overview", href: "/dashboard/website", icon: "▣", roles: ["SUPER_ADMIN", "ADMIN"] },
            { title: "Homepage", href: "/dashboard/website/homepage", icon: "▤", roles: ["SUPER_ADMIN", "ADMIN"] },
            { title: "Pages", href: "/dashboard/website/pages", icon: "▤", roles: ["SUPER_ADMIN", "ADMIN"] },
            { title: "Leadership", href: "/dashboard/website/leaders", icon: "♔", roles: ["SUPER_ADMIN", "ADMIN"] },
            { title: "Events", href: "/dashboard/website/events", icon: "◷", roles: ["SUPER_ADMIN", "ADMIN"] },
            { title: "News", href: "/dashboard/website/news", icon: "☰", roles: ["SUPER_ADMIN", "ADMIN"] },
            { title: "Gallery", href: "/dashboard/website/gallery", icon: "▧", roles: ["SUPER_ADMIN", "ADMIN"] },
            { title: "Contact", href: "/dashboard/website/contact", icon: "✉", roles: ["SUPER_ADMIN", "ADMIN"] },
        ],
    },
    {
        title: "Directory",
        href: "/dashboard/member-directory",
        icon: "◎",
        roles: ["SUPER_ADMIN", "ADMIN"],
    },
    {
        title: "Communication",
        href: "/dashboard/communication",
        icon: "✉",
        roles: ["SUPER_ADMIN", "ADMIN"],
    },
    {
        title: "Audit Logs",
        href: "/dashboard/audit-logs",
        icon: "◷",
        roles: ["SUPER_ADMIN"],
    },
    {
        title: "Dashboard Users",
        href: "/dashboard/users",
        icon: "♙",
        roles: ["SUPER_ADMIN"],
    },
    {
        title: "Settings",
        href: "/dashboard/settings",
        icon: "⚙",
        roles: ["SUPER_ADMIN"],
    },
];

function canViewItem(item: MenuItem, role: Role) {
    if (!item.roles || item.roles.length === 0) return true;
    return item.roles.includes(role);
}

export default function DashboardSidebarNav({ role }: { role: Role }) {
    const pathname = usePathname();
    const [openSection, setOpenSection] = useState<string | null>(null);

    const visibleMenu = menu
        .filter((item) => canViewItem(item, role))
        .map((item) => ({
            ...item,
            children: item.children?.filter((child) => canViewItem(child, role)),
        }));

    function toggleSection(title: string) {
        setOpenSection((current) => (current === title ? null : title));
    }

    function closeSections() {
        setOpenSection(null);
    }

    return (
        <nav className="mt-2 flex h-[calc(100dvh-4.5rem)] flex-col gap-0.5 overflow-y-auto px-2 pb-2">
            <Link
                href="/member/dashboard"
                onClick={closeSections}
                className="mb-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#C1121F]"
            >
                <span>←</span>
                <span>Back to Member Portal</span>
            </Link>
            {visibleMenu.map((item) => {
                const active =
                    pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));

                if (item.children && item.children.length > 0) {
                    const isOpen = openSection === item.title || active;

                    return (
                        <div key={item.href}>
                            <button
                                type="button"
                                onClick={() => toggleSection(item.title)}
                                className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left transition ${active
                                    ? "bg-red-50 text-[#C1121F]"
                                    : "text-slate-600 hover:bg-red-50 hover:text-[#C1121F]"
                                    }`}
                            >
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-base leading-none">
                                    {item.icon}
                                </span>

                                <span className="flex-1 text-sm font-semibold leading-none">
                                    {item.title}
                                </span>

                                <span
                                    className={`text-xs font-semibold transition ${isOpen ? "rotate-180" : ""
                                        }`}
                                >
                                    ▾
                                </span>
                            </button>

                            {isOpen && (
                                <div className="ml-6 mt-1 grid gap-1 border-l border-slate-200 pl-3">
                                    {item.children.map((child) => {
                                        const childActive = pathname === child.href;

                                        return (
                                            <Link
                                                key={child.href}
                                                href={child.href}
                                                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${childActive
                                                    ? "bg-[#C1121F] text-white"
                                                    : "text-slate-500 hover:bg-red-50 hover:text-[#C1121F]"
                                                    }`}
                                            >
                                                <span>{child.icon}</span>
                                                <span>{child.title}</span>
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    );
                }

                return (
                    <Link
                        key={item.href}
                        href={item.href}
                        title={item.title}
                        onClick={closeSections}
                        className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 transition ${active
                            ? "bg-red-50 text-[#C1121F]"
                            : "text-slate-600 hover:bg-red-50 hover:text-[#C1121F]"
                            }`}
                    >
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-base leading-none">
                            {item.icon}
                        </span>

                        <span className="text-sm font-semibold leading-none">
                            {item.title}
                        </span>
                    </Link>
                );
            })}
        </nav>
    );
}
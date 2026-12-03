import Image from "next/image";
import { redirect } from "next/navigation";
import MobileDashboardMenu from "./MobileDashboardMenu";
import Logo from "@/app/assets/logo.png";
import DashboardSidebarNav from "./DashboardSidebarNav";
import { getAuthUser } from "@/lib/auth";
import { canAccessDashboard } from "@/lib/roles";
import IdleLogout from "../components/security/IdleLogout";

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const user = await getAuthUser();

    if (!user) {
        redirect("/member/login");
    }

    if (user.adminStatus !== "ACTIVE" || !canAccessDashboard(user.adminRole)) {
        redirect("/member/login");
    }

    return (
        <div className="ahpk-portal min-h-screen bg-slate-50 font-sans">
            <IdleLogout timeoutMinutes={30} logoutUrl="/logout" />
            <aside className="ahpk-portal-sidebar fixed left-0 top-0 z-40 hidden h-screen w-52 bg-white md:block">
                <div className="ahpk-portal-brand flex h-16 items-center gap-3 bg-[#111111] px-3">
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white p-1 shadow-lg">
                        <Image
                            src={Logo}
                            alt="AHPK Logo"
                            width={52}
                            height={52}
                            className="object-contain"
                            priority
                        />
                    </div>

                    <div>
                        <p className="text-xs font-bold tracking-[0.25em] text-[#F3C64E]">
                            AHPK
                        </p>
                        <p className="mt-1 text-xs font-bold leading-tight text-white">
                            Admin Portal
                        </p>
                    </div>
                </div>

                <DashboardSidebarNav role={user.adminRole} />
            </aside>

            <div className="ahpk-portal-body min-w-0 md:ml-52">
                <header className="ahpk-portal-header sticky top-0 z-30 bg-[#111111] text-white shadow-sm">
                    <div className="flex min-h-16 items-center justify-between gap-2 px-3 py-2 md:px-4">
                        <div className="flex items-center gap-3">
                            <MobileDashboardMenu role={user.adminRole} />

                            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-2 md:hidden">
                                <Image
                                    src={Logo}
                                    alt="AHPK Logo"
                                    width={42}
                                    height={42}
                                    className="object-contain"
                                    priority
                                />
                            </div>
                        </div>

                        <div className="flex items-center gap-3">
                            <div className="hidden text-right lg:block">
                                <p className="font-bold">{user.name || "AHPK User"}</p>
                                <p className="text-sm font-semibold text-white/70">
                                    {user.adminRole.replace("_", " ")}
                                </p>
                            </div>

                            <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-white text-xl font-bold text-[#C1121F] sm:flex">
                                {(user.name || user.email || "A").charAt(0).toUpperCase()}
                            </div>

                            <form action="/logout" method="GET">
                                <button
                                    type="submit"
                                    className="cursor-pointer rounded-xl bg-[#C1121F] px-3 py-2 text-sm font-semibold text-white transition hover:bg-red-800 md:rounded-lg md:px-4"
                                >
                                    Logout
                                </button>
                            </form>
                        </div>
                    </div>
                </header>

                <main className="ahpk-portal-content min-w-0 p-3 md:p-4">{children}</main>
            </div>
        </div>
    );
}
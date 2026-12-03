"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export default function MemberNavLink({title,href,icon}:{title:string;href:string;icon:string}) {
    const pathname=usePathname();
    const active=pathname===href || pathname.startsWith(href+"/");
    return <Link href={href} title={title} aria-current={active ? "page" : undefined} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold transition ${active ? "bg-red-50 text-[#C1121F]" : "text-slate-600 hover:bg-slate-100 hover:text-[#C1121F]"}`}><span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-base">{icon}</span><span className="truncate">{title}</span></Link>;
}

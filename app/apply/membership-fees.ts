type CategoryFees = { registrationFee: number; annualFee: number };
type ApplicationFees = { quotedRegistrationFee?: number | null; quotedAnnualFee?: number | null; category?: CategoryFees | null };

export function membershipFees(category?: CategoryFees | null) {
    const registration = category?.registrationFee ?? 0;
    const annual = category?.annualFee ?? 0;
    const minor = Math.round(registration * 100) + Math.round(annual * 100);
    return { registration, annual, minor, total: minor / 100 };
}
export function applicationFees(application: ApplicationFees) {
    return membershipFees({
        registrationFee: application.quotedRegistrationFee ?? application.category?.registrationFee ?? 0,
        annualFee: application.quotedAnnualFee ?? application.category?.annualFee ?? 0,
    });
}
export function readFee(form: FormData, name: string) {
    const raw = form.get(name);
    if (typeof raw !== "string" || !/^\d+(\.\d{1,2})?$/.test(raw.trim())) throw new Error("Enter a non-negative fee with up to two decimal places.");
    const value = Number(raw);
    if (!Number.isFinite(value) || value > 10000000) throw new Error("Invalid fee amount.");
    return value;
}

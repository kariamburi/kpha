"use client";

import { membershipFees } from "./membership-fees";
import {
    type ReactNode,
    useMemo,
    useState,
    useEffect,
} from "react";

import {
    submitApplication,
    saveApplicationDraft,
    getMyApplicationDraft,
    startNewApplication,
} from "./actions";

import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    BriefcaseBusiness,
    Check,
    CheckCircle2,
    ChevronRight,
    Circle,
    CreditCard,
    FileCheck2,
    FileText,
    GraduationCap,
    IdCard,
    LockKeyhole,
    Mail,
    Phone,
    ShieldCheck,
    UploadCloud,
    UserRound,
    WalletCards,
} from "lucide-react";

type Category = {
    id: string;
    name: string;
    description: string | null;
    annualFee: number;
    registrationFee: number;
    active: boolean;
};

const steps = [
    "Personal Info",
    "Membership",
    "Documents",
    "Review & Submit",
];

const emptyForm = {
        applicationId: "",

        // Personal
        fullName: "",
        email: "",
        phone: "",
        idNumber: "",

        // Membership
        categoryId: "",

        // Education
        qualification: "",
        institution: "",

        // Current employment
        position: "",
        employer: "",

        // Professional experience
        experience: "",

        // Data protection
        dataProtectionConsent: false,

        // Documents
        idDocumentUrl: "",
        qualificationDocUrl: "",
        cvDocumentUrl: "",
};

export default function ApplyClient({
    categories,
}: {
    categories: Category[];
}) {
    const [started, setStarted] = useState(false);
    const [showDocumentsNotice, setShowDocumentsNotice] = useState(false);
    const [step, setStep] = useState(0);
    const [saving, setSaving] = useState(false);
    const [paying, setPaying] = useState(false);
    const [error, setError] = useState("");
    const [loadingDraft, setLoadingDraft] = useState(true);
    const [savedInfo, setSavedInfo] = useState("");

    const [files, setFiles] = useState({
        idDocument: null as File | null,
        qualificationDoc: null as File | null,
        cvDocument: null as File | null,
    });

    const [formData, setFormData] = useState({ ...emptyForm });

    useEffect(() => {
        let active = true;
        getMyApplicationDraft().then((draft) => {
            if (!active || !draft) return;
            setFormData({
                applicationId: draft.applicationId,
                fullName: draft.fullName ?? "", email: draft.email ?? "", phone: draft.phone ?? "",
                idNumber: draft.idNumber ?? "", categoryId: draft.categoryId ?? "",
                qualification: draft.qualification ?? "", institution: draft.institution ?? "",
                position: draft.position ?? "", employer: draft.employer ?? "",
                experience: draft.experience ?? "", dataProtectionConsent: draft.dataProtectionConsent,
                idDocumentUrl: draft.idDocumentUrl ?? "", qualificationDocUrl: draft.qualificationDocUrl ?? "",
                cvDocumentUrl: draft.cvDocumentUrl ?? "",
            });
            const personal = Boolean(draft.fullName && draft.email && draft.phone && draft.idNumber);
            const professional = Boolean(draft.categoryId && draft.qualification && draft.institution && draft.position && draft.employer && draft.experience);
            const documents = Boolean(draft.idDocumentUrl && draft.qualificationDocUrl && draft.cvDocumentUrl);
            setStep(!personal ? 0 : !professional ? 1 : !documents ? 2 : 3);
            setStarted(true);
            setSavedInfo("Your saved application has been restored.");
        }).catch(() => { if (active) setSavedInfo("Unable to restore saved progress. You can start a new application."); }).finally(() => { if (active) setLoadingDraft(false); });
        return () => { active = false; };
    }, []);

    async function beginFresh() {
        if (formData.applicationId && !window.confirm("Start a new application? Your previous saved application will remain with AHPK, but this browser will no longer resume it.")) return;
        setSaving(true);
        setError("");
        try {
            await startNewApplication();
            setFormData({ ...emptyForm });
            setFiles({ idDocument: null, qualificationDoc: null, cvDocument: null });
            setStep(0);
            setSavedInfo("");
            setStarted(false);
            setShowDocumentsNotice(true);
        } catch { setError("Unable to start a new application. Please try again."); }
        finally { setSaving(false); }
    }

    async function saveAndExit() {
        setError("");
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
            setError("Enter your email address before saving.");
            return;
        }
        setSaving(true);
        try {
            await saveDraft();
            setSavedInfo("Your progress is saved. Return using the same browser to continue.");
            setStarted(false);
        } catch (e) { setError(e instanceof Error ? e.message : "Unable to save your application."); }
        finally { setSaving(false); }
    }

    const selectedCategory = useMemo(
        () =>
            categories.find(
                (category) =>
                    category.id ===
                    formData.categoryId,
            ),
        [categories, formData.categoryId],
    );

    const isFreeCategory =
        !!selectedCategory &&
        membershipFees(selectedCategory).minor <= 0;

    const progress = Math.round(
        ((step + 1) / steps.length) * 100,
    );

    function updateField<
        K extends keyof typeof formData,
    >(
        name: K,
        value: (typeof formData)[K],
    ) {
        setFormData((previous) => ({
            ...previous,
            [name]: value,
        }));
    }

    function updateFile(
        name: keyof typeof files,
        file: File | null,
    ) {
        setFiles((previous) => ({
            ...previous,
            [name]: file,
        }));
    }

    async function saveDraft(
        extra?: Partial<typeof formData>,
    ) {
        const merged = {
            ...formData,
            ...extra,
        };

        const result =
            await saveApplicationDraft({
                applicationId:
                    merged.applicationId,

                data: {
                    fullName:
                        merged.fullName,

                    email:
                        merged.email,

                    phone:
                        merged.phone,

                    idNumber:
                        merged.idNumber,

                    categoryId:
                        merged.categoryId,

                    qualification:
                        merged.qualification,

                    institution:
                        merged.institution,

                    position:
                        merged.position,

                    employer:
                        merged.employer,

                    experience:
                        merged.experience,

                    dataProtectionConsent:
                        merged.dataProtectionConsent,

                    idDocumentUrl:
                        merged.idDocumentUrl,

                    qualificationDocUrl:
                        merged.qualificationDocUrl,

                    cvDocumentUrl:
                        merged.cvDocumentUrl,
                },
            });

        if (
            !result.ok ||
            !result.applicationId
        ) {
            throw new Error(
                result.error ||
                "Failed to save application",
            );
        }

        setFormData((previous) => ({
            ...previous,
            ...extra,

            applicationId:
                result.applicationId!,
        }));

        return result.applicationId;
    }

    async function uploadDocuments(
        applicationId: string,
    ) {
        if (
            (!files.idDocument && !formData.idDocumentUrl) ||
            (!files.qualificationDoc && !formData.qualificationDocUrl) ||
            (!files.cvDocument && !formData.cvDocumentUrl)
        ) {
            throw new Error(
                "Please upload ID copy, certificate and CV.",
            );
        }

        const body = new FormData();

        body.append(
            "applicationId",
            applicationId,
        );

        // Only append files that the applicant selected. Saved document
        // URLs can be reused when a draft is resumed, but FormData cannot
        // accept null values.
        if (files.idDocument instanceof File) {
            body.append("idDocument", files.idDocument);
        }

        if (files.qualificationDoc instanceof File) {
            body.append("qualificationDoc", files.qualificationDoc);
        }

        if (files.cvDocument instanceof File) {
            body.append("cvDocument", files.cvDocument);
        }

        const response = await fetch(
            "/api/applications/upload-documents",
            {
                method: "POST",
                body,
            },
        );

        const data =
            await response.json();

        if (
            !response.ok ||
            !data.ok
        ) {
            throw new Error(
                data.error ||
                "Failed to upload documents.",
            );
        }

        const uploaded = {
            idDocumentUrl:
                data.idDocumentUrl,

            qualificationDocUrl:
                data.qualificationDocUrl,

            cvDocumentUrl:
                data.cvDocumentUrl,
        };

        setFormData((previous) => ({
            ...previous,
            ...uploaded,
        }));

        return uploaded;
    }

    function validateAll(): { step: number; message: string } | null {
        const personal: Array<[string, string]> = [
            [formData.fullName, "Full name"], [formData.email, "Email"],
            [formData.phone, "Phone"], [formData.idNumber, "ID/passport"],
        ];
        const missingPersonal = personal.filter(([v]) => !v.trim()).map(([, label]) => label);
        if (missingPersonal.length) return { step: 0, message: `Required: ${missingPersonal.join(", ")}.` };
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim()))
            return { step: 0, message: "Enter a valid email address." };
        if (formData.phone.replace(/\D/g, "").length < 9)
            return { step: 0, message: "Enter a valid phone number." };
        const professional = [formData.categoryId, formData.qualification, formData.institution,
            formData.position, formData.employer, formData.experience];
        if (professional.some(v => !v.trim()))
            return { step: 1, message: "All membership, education, employer and experience fields marked * are required." };
        if (!((files.idDocument || formData.idDocumentUrl) &&
              (files.qualificationDoc || formData.qualificationDocUrl) &&
              (files.cvDocument || formData.cvDocumentUrl)))
            return { step: 2, message: "Upload the ID/passport, qualification certificate and CV." };
        if (!formData.dataProtectionConsent)
            return { step: 3, message: "Data protection consent is required." };
        return null;
    }

    function requireCompleteBeforeSubmission(): boolean {
        const invalid = validateAll();
        if (!invalid) return true;
        setError(invalid.message);
        setStep(invalid.step);
        return false;
    }

    async function nextStep() {
        setError("");

        /*
         * STEP 1:
         * Personal Information
         */
        if (
            step === 0 &&
            (
                !formData.fullName ||
                !formData.email ||
                !formData.phone ||
                !formData.idNumber
            )
        ) {
            setError(
                "Please complete all personal information fields.",
            );

            return;
        }

        /*
         * STEP 2:
         * Membership / Professional Background
         */
        if (
            step === 1 &&
            (
                !formData.categoryId ||
                !formData.qualification ||
                !formData.institution ||
                !formData.position ||
                !formData.employer ||
                !formData.experience
            )
        ) {
            setError(
                "Please complete your membership, education, current employment and professional experience details.",
            );

            return;
        }

        /*
         * STEP 3:
         * Documents
         */
        if (step === 2 && (
            (!files.idDocument && !formData.idDocumentUrl) ||
            (!files.qualificationDoc && !formData.qualificationDocUrl) ||
            (!files.cvDocument && !formData.cvDocumentUrl)
        )) {
            setError("Please upload ID copy, certificate and CV.");
            return;
        }
        if (step === 2 && (files.idDocument || files.qualificationDoc || files.cvDocument) &&
            (!files.idDocument || !files.qualificationDoc || !files.cvDocument)) {
            setError("To replace documents, please select all three files.");
            return;
        }

        const invalid = validateAll();
        if (invalid && invalid.step <= step) {
            setError(invalid.message);
            setStep(invalid.step);
            return;
        }

        setSaving(true);

        try {
            const applicationId =
                await saveDraft();

            if (step === 2 && files.idDocument && files.qualificationDoc && files.cvDocument) {
                const uploaded =
                    await uploadDocuments(
                        applicationId,
                    );

                await saveDraft({ ...uploaded, applicationId });
            }

            setStep((current) =>
                Math.min(
                    current + 1,
                    steps.length - 1,
                ),
            );
        } catch (caughtError) {
            setError(
                caughtError instanceof Error
                    ? caughtError.message
                    : "Failed to save application. Try again.",
            );
        } finally {
            setSaving(false);
        }
    }

    async function handleSubmitApplication() {
        setError("");

        if (!selectedCategory) {
            setError(
                "Please select a membership category first.",
            );

            return;
        }

        if (
            !formData.dataProtectionConsent
        ) {
            setError(
                "You must provide data protection consent before submitting your application.",
            );

            return;
        }

        if (!requireCompleteBeforeSubmission()) return;

        setPaying(true);

        try {
            /*
             * Save the consent state and all
             * application details before completion.
             */
            const applicationId =
                await saveDraft();

            const result =
                await submitApplication(
                    applicationId,
                );

            if (!result.ok) {
                setError(
                    result.error ||
                    "Failed to complete application.",
                );

                return;
            }

            window.location.href =
                `/apply/success?applicationId=${applicationId}`;
        } catch {
            setError(
                "Failed to complete application. Try again.",
            );
        } finally {
            setPaying(false);
        }
    }

    function previousStep() {
        setError("");

        setStep((current) =>
            Math.max(
                current - 1,
                0,
            ),
        );
    }

    if (loadingDraft) return <main className="p-8 text-center text-slate-600" role="status">Loading application…</main>;

    if (!started) {
        return (
            <main className="min-h-screen bg-white text-slate-950">
                <section className="border-b border-slate-300 bg-white">
                    <div className="mx-auto max-w-7xl px-5 py-5 sm:px-6 sm:py-6 lg:px-8">
                        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-500">
                            <a href="/" className="transition hover:text-[#C8102E]">Home</a>
                            <ChevronRight className="h-4 w-4 text-slate-300" />
                            <a href="/members-section/membership-categories" className="transition hover:text-[#C8102E]">Membership Categories</a>
                            <ChevronRight className="h-4 w-4 text-slate-300" />
                            <span className="text-[#C8102E]" aria-current="page">Apply for Membership</span>
                        </nav>
                        <div className="mt-5 max-w-4xl">
                            <h1 className="text-4xl font-black leading-tight tracking-tight sm:text-5xl">Apply for AHPK Membership</h1>
                            <p className="mt-3 max-w-3xl text-base leading-7 text-slate-600 sm:text-lg">
                                Review membership requirements and annual fees. Submit your application for Secretariat approval before making any payment.
                            </p>
                        </div>
                    </div>
                </section>

                <section className="py-6 sm:py-8">
                    <div className="mx-auto grid max-w-7xl gap-7 px-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:px-8">
                        <article className="min-w-0 space-y-6">
                            <section className="border-t-4 border-[#C8102E] pt-4">
                                <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Before you start</h2>
                                <p className="mt-2 text-sm leading-7 text-slate-600 sm:text-base">
                                    The online registration has four steps: Personal Information, Membership Details, Documents, and Review &amp; Submit. AHPK will review your application before requesting any payment.
                                </p>
                                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-7 text-slate-700 marker:text-[#C8102E] sm:text-base">
                                    <li><strong className="text-slate-950">Personal details:</strong> Your legal name, email address, phone number, and national ID or passport number.</li>
                                    <li><strong className="text-slate-950">Membership category:</strong> Choose the category that best matches your professional or educational background.</li>
                                    <li><strong className="text-slate-950">Education:</strong> Your highest relevant qualification and the institution attended.</li>
                                    <li><strong className="text-slate-950">Professional background:</strong> Your current position, employer, and a short description of your experience.</li>
                                    <li><strong className="text-slate-950">Supporting documents:</strong> A readable ID/passport copy, relevant certificate, and current CV or professional profile (PDF, JPG, or PNG).</li>
                                    <li><strong className="text-slate-950">Final review:</strong> Data protection consent, followed by Secretariat review before any fee is requested.</li>
                                </ul>
                            </section>

                            <section className="border-t border-slate-300 pt-4">
                                <h2 className="text-2xl font-black tracking-tight">Membership Categories &amp; Fees</h2>
                                <p className="mt-2 text-sm leading-6 text-slate-600">
                                    Review the membership categories and annual fees below. Select the category that best matches your qualifications and professional experience.
                                </p>
                                <div role="note" className="mt-4 border-l-4 border-[#C8102E] bg-red-50 px-4 py-3">
                                    <div className="flex items-start gap-2">
                                        <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#C8102E]" />
                                        <p className="text-sm leading-6 text-slate-800">
                                            <strong className="text-slate-950">No payment is required to apply.</strong>{" "}
                                            The AHPK Secretariat will review your application and confirm your membership category first. If approved, you will receive instructions to pay the applicable registration and annual membership fees.
                                        </p>
                                    </div>
                                </div>
                                {categories.length ? (
                                    <ul className="mt-3 list-disc space-y-1.5 pl-5 marker:text-[#C8102E]">
                                        {categories.map((category) => (
                                            <li key={category.id} className="text-sm leading-7 text-slate-700">
                                                <strong className="text-slate-950">{category.name}</strong>{" — "}
                                                {`Registration: KES ${category.registrationFee.toLocaleString()} · Annual: KES ${category.annualFee.toLocaleString()} · New member: KES ${membershipFees(category).total.toLocaleString()}`}
                                                {category.description ? <span className="block text-slate-500">{category.description}</span> : null}
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="mt-3 text-sm font-semibold text-amber-800">There are currently no active membership categories. Please contact the Secretariat before applying.</p>
                                )}
                                <a href="/members-section/membership-categories" className="mt-3 inline-flex items-center gap-2 text-sm font-black text-[#C8102E] hover:underline">
                                    Compare membership requirements <ArrowRight className="h-4 w-4" />
                                </a>
                            </section>

                            {formData.applicationId && <section className="border-t border-slate-300 pt-4">
                                <h2 className="text-2xl font-black tracking-tight">Your Saved Application</h2>
                                <p className="mt-2 text-sm text-slate-600">Continue where you left off on this browser, or start a new application below.</p>
                                <button type="button" disabled={saving || loadingDraft} onClick={() => { setStarted(true); window.scrollTo({top:0}); }} className="mt-3 bg-slate-900 px-5 py-3 text-sm font-bold text-white">Continue Application</button>
                            </section>}
                            {savedInfo && <p role="status" className="text-sm text-emerald-700">{savedInfo}</p>}
                            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                            <section className="border-t border-slate-300 pt-4">
                                <h2 className="text-2xl font-black tracking-tight">How Membership Registration Works</h2>
                                <ol className="mt-4 grid gap-3 sm:grid-cols-3">
                                    <li className="border border-slate-200 p-4">
                                        <FileText aria-hidden="true" className="h-6 w-6 text-[#C8102E]" />
                                        <h3 className="mt-2 text-sm font-black text-slate-950">1. Apply</h3>
                                        <p className="mt-1 text-xs leading-5 text-slate-600">Complete the form and upload your supporting documents.</p>
                                    </li>
                                    <li className="border border-slate-200 p-4">
                                        <FileCheck2 aria-hidden="true" className="h-6 w-6 text-[#C8102E]" />
                                        <h3 className="mt-2 text-sm font-black text-slate-950">2. Review</h3>
                                        <p className="mt-1 text-xs leading-5 text-slate-600">The Secretariat assesses your application and confirms your category.</p>
                                    </li>
                                    <li className="border border-slate-200 p-4">
                                        <CreditCard aria-hidden="true" className="h-6 w-6 text-[#C8102E]" />
                                        <h3 className="mt-2 text-sm font-black text-slate-950">3. Pay (if applicable)</h3>
                                        <p className="mt-1 text-xs leading-5 text-slate-600">Pay the approved category fee only after approval. No payment for no-fee categories.</p>
                                    </li>
                                </ol>
                                <p className="mt-3 flex items-start gap-2 text-sm font-semibold leading-6 text-emerald-800">
                                    <CheckCircle2 aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
                                    Application submission is free. Any applicable membership fee is payable only after approval.
                                </p>
                            </section>
                            <section className="border-t border-slate-300 pt-4">
                                <h2 className="text-2xl font-black tracking-tight">Ready to Apply for AHPK Membership?</h2>
                                <p className="mt-2 text-sm leading-7 text-slate-600">
                                    Start by providing your personal details, selecting a membership category and uploading your required documents. You can save your progress and return later.
                                </p>
                                <p className="mt-2 text-sm font-semibold leading-7 text-slate-800">
                                    No payment is required at this stage. Once the Secretariat approves your application and confirms your membership category, payment instructions will be provided if a fee applies.
                                </p>
                                <button
                                    type="button"
                                    disabled={categories.length === 0 || loadingDraft || saving}
                                    onClick={beginFresh}
                                    className="group mt-4 inline-flex min-h-12 items-center justify-center gap-2 bg-[#C8102E] px-7 text-sm font-black text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {formData.applicationId ? "Start New Application" : "Start Registration"} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                                </button>
                            </section>
                        </article>

                        <aside className="space-y-4 lg:sticky lg:top-28">
                            <section className="border-t-4 border-[#C8102E] bg-slate-50 p-5">
                                <div className="flex items-center gap-2">
                                    <FileCheck2 className="h-5 w-5 text-[#C8102E]" />
                                    <h2 className="text-lg font-black">Document checklist</h2>
                                </div>
                                <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
                                    <li className="flex items-start gap-2"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#C8102E]" /> National ID or passport copy</li>
                                    <li className="flex items-start gap-2"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#C8102E]" /> Qualification certificate</li>
                                    <li className="flex items-start gap-2"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-[#C8102E]" /> Updated CV or profile</li>
                                </ul>
                                <p className="mt-3 border-t border-slate-200 pt-3 text-xs leading-5 text-slate-500">Documents must be clear and readable. Accepted formats: PDF, JPG and PNG.</p>
                            </section>
                            <section className="border-t-4 border-slate-950 p-5">
                                <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-[#C8102E]" /><h2 className="text-lg font-black">Need assistance?</h2></div>
                                <p className="mt-2 text-sm leading-6 text-slate-600">Not sure which category applies to you? Contact the AHPK Secretariat before starting.</p>
                                <a href="/contact" className="mt-3 inline-flex items-center gap-2 text-sm font-black text-[#C8102E] hover:underline">Contact Secretariat <ArrowRight className="h-4 w-4" /></a>
                            </section>
                        </aside>
                    </div>
                </section>
                {showDocumentsNotice && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation">
                        <div role="dialog" aria-modal="true" aria-labelledby="documentsNoticeTitle" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
                            <h2 id="documentsNoticeTitle" className="text-2xl font-black text-slate-950">Documents required before applying</h2>
                            <p className="mt-3 text-sm text-slate-700">Please have these documents ready to upload before starting your application:</p>
                            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm font-semibold text-slate-800">
                                <li>National ID or passport copy</li>
                                <li>Professional or academic certificate copy</li>
                                <li>Updated CV / professional profile</li>
                            </ul>
                            <p className="mt-4 text-sm text-slate-600">Accepted document formats: PDF, JPG and PNG. Applications are reviewed before any membership payment is requested.</p>
                            <div className="mt-6 flex flex-wrap justify-end gap-3">
                                <button type="button" onClick={() => setShowDocumentsNotice(false)} className="rounded-lg border border-slate-300 px-5 py-3 font-bold">Go Back</button>
                                <button type="button" autoFocus onClick={() => { setShowDocumentsNotice(false); setStarted(true); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="rounded-lg bg-[#C8102E] px-5 py-3 font-bold text-white">I Have My Documents – Continue</button>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-white text-slate-950">
            {/* =====================================================
                MASTHEAD
            ===================================================== */}
            <section className="border-b border-slate-300 bg-white">
                <div className="mx-auto max-w-7xl px-5 py-5 sm:px-6 sm:py-6 lg:px-8">
                    <nav
                        aria-label="Breadcrumb"
                        className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-500"
                    >
                        <a
                            href="/"
                            className="transition hover:text-[#C8102E]"
                        >
                            Home
                        </a>

                        <ChevronRight className="h-4 w-4 text-slate-300" />

                        <a
                            href="/members-section/constitution-rules/membership"
                            className="transition hover:text-[#C8102E]"
                        >
                            Membership
                        </a>

                        <ChevronRight className="h-4 w-4 text-slate-300" />

                        <span
                            className="text-[#C8102E]"
                            aria-current="page"
                        >
                            Apply
                        </span>
                    </nav>

                    <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
                        <div className="max-w-3xl">
                            <h1 className="text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
                                Membership Application
                            </h1>
                            <p className="mt-2 text-sm leading-6 text-slate-600 sm:text-base">
                                Complete the four steps below. Your details are saved as you continue.
                            </p>
                        </div>
                        <div className="flex items-center gap-2 border-l-4 border-[#C8102E] bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">
                            <ShieldCheck className="h-5 w-5 shrink-0 text-[#C8102E]" />
                            Secure membership application
                        </div>
                    </div>
                </div>
            </section>

            {/* =====================================================
                APPLICATION
            ===================================================== */}
            <section className="bg-white py-4 sm:py-6">
                <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
                    <button type="button" disabled={saving || paying} onClick={beginFresh} className="mb-4 ml-4 float-right text-sm font-bold text-[#C8102E] underline">Start New Application</button>
                    <button type="button" onClick={() => { setStarted(false); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-[#C8102E] hover:underline">
                        <ArrowLeft className="h-4 w-4" /> View application requirements
                    </button>
                    <ApplicationProgress
                        step={step}
                        progress={progress}
                        onNavigate={(index) => {
                            if (saving || paying) return;
                            setError("");
                            setStep(index);
                        }}
                    />

                    <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
                        <section className="min-w-0 border-t-4 border-[#C8102E] pt-3">
                            {error ? (
                                <div
                                    role="alert"
                                    className="mb-5 flex items-start gap-3 border-l-4 border-red-600 bg-red-50 px-4 py-3 text-sm font-semibold leading-6 text-red-700"
                                >
                                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />

                                    <span>
                                        {error}
                                    </span>
                                </div>
                            ) : null}

                            {/* =========================================
                                STEP 1 - PERSONAL INFORMATION
                            ========================================= */}
                            {step === 0 ? (
                                <StepCard
                                    icon={
                                        <UserRound />
                                    }
                                    eyebrow="Applicant Details"
                                    title="Personal Information"
                                    subtitle="Provide your official name, contact details and identification information."
                                >
                                    <div className="grid gap-3 md:grid-cols-2">
                                        <Input
                                            name="fullName"
                                            label="Full name"
                                            placeholder="Enter your full legal name"
                                            autoComplete="name"
                                            icon={
                                                <UserRound />
                                            }
                                            value={
                                                formData.fullName
                                            }
                                            onChange={(
                                                value,
                                            ) =>
                                                updateField(
                                                    "fullName",
                                                    value,
                                                )
                                            }
                                        />

                                        <Input
                                            name="email"
                                            label="Email address"
                                            type="email"
                                            placeholder="name@example.com"
                                            autoComplete="email"
                                            icon={
                                                <Mail />
                                            }
                                            value={
                                                formData.email
                                            }
                                            onChange={(
                                                value,
                                            ) =>
                                                updateField(
                                                    "email",
                                                    value,
                                                )
                                            }
                                        />

                                        <Input
                                            name="phone"
                                            label="Phone number"
                                            type="tel"
                                            placeholder="+254 700 000 000"
                                            autoComplete="tel"
                                            icon={
                                                <Phone />
                                            }
                                            value={
                                                formData.phone
                                            }
                                            onChange={(
                                                value,
                                            ) =>
                                                updateField(
                                                    "phone",
                                                    value,
                                                )
                                            }
                                        />

                                        <Input
                                            name="idNumber"
                                            label="ID or passport number"
                                            placeholder="Enter identification number"
                                            icon={
                                                <IdCard />
                                            }
                                            value={
                                                formData.idNumber
                                            }
                                            onChange={(
                                                value,
                                            ) =>
                                                updateField(
                                                    "idNumber",
                                                    value,
                                                )
                                            }
                                        />
                                    </div>
                                </StepCard>
                            ) : null}

                            {/* =========================================
                                STEP 2 - MEMBERSHIP DETAILS
                            ========================================= */}
                            {step === 1 ? (
                                <StepCard
                                    icon={
                                        <GraduationCap />
                                    }
                                    eyebrow="Professional Background"
                                    title="Membership Details"
                                    subtitle="Choose your membership category and provide your educational background, current employment and professional experience."
                                >
                                    {/* MEMBERSHIP CATEGORY */}
                                    <div>
                                        <Label
                                            htmlFor="categoryId"
                                            text="Membership category *"
                                        />

                                        <div className="relative mt-1.5">
                                            <select
                                                id="categoryId"
                                                name="categoryId"
                                                required
                                                value={
                                                    formData.categoryId
                                                }
                                                onChange={(
                                                    event,
                                                ) =>
                                                    updateField(
                                                        "categoryId",
                                                        event
                                                            .target
                                                            .value,
                                                    )
                                                }
                                                className="min-h-12 w-full appearance-none border border-slate-300 bg-white px-4 py-3 pr-12 text-sm font-semibold text-slate-800 outline-none transition hover:border-slate-400 focus:border-[#C8102E] focus:ring-2 focus:ring-red-100"
                                            >
                                                <option value="">
                                                    Select membership category
                                                </option>

                                                {categories.map(
                                                    (
                                                        category,
                                                    ) => (
                                                        <option
                                                            key={
                                                                category.id
                                                            }
                                                            value={
                                                                category.id
                                                            }
                                                        >
                                                            {
                                                                category.name
                                                            }
                                                        </option>
                                                    ),
                                                )}
                                            </select>

                                            <ChevronRight className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 rotate-90 text-slate-400" />
                                        </div>

                                        {selectedCategory ? (
                                            <div className="mt-4 border-l-4 border-[#C8102E] bg-slate-50 px-4 py-3">
                                                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                                    <div>
                                                        <p className="text-sm font-black text-slate-950">
                                                            {
                                                                selectedCategory.name
                                                            }
                                                        </p>

                                                        {selectedCategory.description ? (
                                                            <p className="mt-1 max-w-2xl text-sm font-medium leading-6 text-slate-600">
                                                                {
                                                                    selectedCategory.description
                                                                }
                                                            </p>
                                                        ) : null}
                                                    </div>

                                                    <span className="shrink-0 border border-red-200 bg-white px-3 py-1.5 text-xs font-black text-[#C8102E]">
                                                        {isFreeCategory
                                                            ? "No online fee"
                                                            : `KES ${membershipFees(selectedCategory).total.toLocaleString()}`}
                                                    </span>
                                                </div>
                                            </div>
                                        ) : null}
                                    </div>

                                    {/* EDUCATION */}
                                    <div className="mt-5">
                                        <SectionHeading
                                            eyebrow="Education"
                                            title="Educational Details"
                                            description="Provide your highest relevant academic or professional qualification."
                                        />

                                        <div className="mt-3 grid gap-3 md:grid-cols-2">
                                            <Input
                                                name="qualification"
                                                label="Highest qualification"
                                                placeholder="Example: Diploma in Hospitality"
                                                icon={
                                                    <GraduationCap />
                                                }
                                                value={
                                                    formData.qualification
                                                }
                                                onChange={(
                                                    value,
                                                ) =>
                                                    updateField(
                                                        "qualification",
                                                        value,
                                                    )
                                                }
                                            />

                                            <Input
                                                name="institution"
                                                label="Institution"
                                                placeholder="Enter college, university or training institution"
                                                icon={
                                                    <GraduationCap />
                                                }
                                                value={
                                                    formData.institution
                                                }
                                                onChange={(
                                                    value,
                                                ) =>
                                                    updateField(
                                                        "institution",
                                                        value,
                                                    )
                                                }
                                            />
                                        </div>
                                    </div>

                                    {/* CURRENT EMPLOYMENT */}
                                    <div className="mt-5">
                                        <SectionHeading
                                            eyebrow="Current Employment"
                                            title="Position & Employer"
                                            description="Provide your current professional role and employer."
                                        />

                                        <div className="mt-3 grid gap-3 md:grid-cols-2">
                                            <Input
                                                name="position"
                                                label="Current position"
                                                placeholder="Example: General Manager"
                                                icon={
                                                    <BriefcaseBusiness />
                                                }
                                                value={
                                                    formData.position
                                                }
                                                onChange={(
                                                    value,
                                                ) =>
                                                    updateField(
                                                        "position",
                                                        value,
                                                    )
                                                }
                                            />

                                            <Input
                                                name="employer"
                                                label="Current employer"
                                                placeholder="Enter organisation or employer"
                                                icon={
                                                    <BriefcaseBusiness />
                                                }
                                                value={
                                                    formData.employer
                                                }
                                                onChange={(
                                                    value,
                                                ) =>
                                                    updateField(
                                                        "employer",
                                                        value,
                                                    )
                                                }
                                            />
                                        </div>
                                    </div>

                                    {/* PROFESSIONAL EXPERIENCE */}
                                    <div className="mt-5">
                                        <SectionHeading
                                            eyebrow="Professional Experience"
                                            title="Work Experience"
                                            description="Briefly describe your relevant professional experience. Do not enter only the number of years."
                                        />

                                        <div className="mt-4">
                                            <Label
                                                htmlFor="experience"
                                                text="Relevant professional experience *"
                                            />

                                            <textarea
                                                id="experience"
                                                name="experience"
                                                required
                                                rows={4}
                                                value={
                                                    formData.experience
                                                }
                                                onChange={(
                                                    event,
                                                ) =>
                                                    updateField(
                                                        "experience",
                                                        event
                                                            .target
                                                            .value,
                                                    )
                                                }
                                                placeholder="Example: Experience in hotel operations, front office management, food and beverage, guest relations, property management or hospitality leadership..."
                                                className="mt-1.5 w-full resize-y border border-slate-300 bg-white px-4 py-3 text-sm font-semibold leading-7 text-slate-800 outline-none transition placeholder:font-medium placeholder:text-slate-400 hover:border-slate-400 focus:border-[#C8102E] focus:ring-2 focus:ring-red-100"
                                            />

                                            <p className="mt-2 text-xs font-medium leading-5 text-slate-500">
                                                Describe the
                                                nature of your
                                                experience rather
                                                than entering a
                                                number of years.
                                            </p>
                                        </div>
                                    </div>
                                </StepCard>
                            ) : null}

                            {/* =========================================
                                STEP 3 - DOCUMENTS
                            ========================================= */}
                            {step === 2 ? (
                                <StepCard
                                    icon={
                                        <UploadCloud />
                                    }
                                    eyebrow="Supporting Documents"
                                    title="Upload Required Documents"
                                    subtitle="Upload clear copies of the required documents for verification by the Secretariat."
                                >
                                    <div className="divide-y divide-slate-300 border-y border-slate-300">
                                        <FileInput
                                            label="ID or passport copy"
                                            description="A clear copy of your national ID or passport."
                                            name="idDocument"
                                            icon={
                                                <IdCard />
                                            }
                                            file={
                                                files.idDocument
                                            }
                                            onChange={(
                                                file,
                                            ) =>
                                                updateFile(
                                                    "idDocument",
                                                    file,
                                                )
                                            }
                                        />

                                        <FileInput
                                            label="Certificate or qualification"
                                            description="Upload your relevant academic or professional certificate."
                                            name="qualificationDoc"
                                            icon={
                                                <GraduationCap />
                                            }
                                            file={
                                                files.qualificationDoc
                                            }
                                            onChange={(
                                                file,
                                            ) =>
                                                updateFile(
                                                    "qualificationDoc",
                                                    file,
                                                )
                                            }
                                        />

                                        <FileInput
                                            label="CV or professional profile"
                                            description="Upload your current curriculum vitae or professional profile."
                                            name="cvDocument"
                                            icon={
                                                <FileText />
                                            }
                                            file={
                                                files.cvDocument
                                            }
                                            onChange={(
                                                file,
                                            ) =>
                                                updateFile(
                                                    "cvDocument",
                                                    file,
                                                )
                                            }
                                        />
                                    </div>

                                    <div className="mt-4 flex items-start gap-3 border-l-4 border-slate-950 bg-slate-50 px-4 py-3">
                                        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C8102E]" />

                                        <p className="text-sm font-medium leading-6 text-slate-600">
                                            Accepted formats
                                            are PDF, JPG and
                                            PNG. Ensure all
                                            documents are clear
                                            and readable before
                                            continuing.
                                        </p>
                                    </div>
                                </StepCard>
                            ) : null}

                            {/* =========================================
                                STEP 4 - REVIEW / SUBMIT
                            ========================================= */}
                            {step === 3 ? (
                                <StepCard
                                    icon={
                                        isFreeCategory ? (
                                            <FileCheck2 />
                                        ) : (
                                            <WalletCards />
                                        )
                                    }
                                    eyebrow="Final Submission"
                                    title={
                                        isFreeCategory
                                            ? "Review and Complete Application"
                                            : "Review and Submit"
                                    }
                                    subtitle={
                                        isFreeCategory
                                            ? "Confirm your information, provide data protection consent and submit for review."
                                            : "Confirm your information and submit for Secretariat approval. Payment is only requested after approval."
                                    }
                                >
                                    {/* REVIEW */}
                                    <div className="border-y border-slate-300">
                                        <div className="border-b border-slate-300 py-4">
                                            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
                                                Selected
                                                membership
                                            </p>

                                            <h3 className="mt-1.5 text-xl font-black text-slate-950">
                                                {selectedCategory?.name ||
                                                    "No category selected"}
                                            </h3>
                                        </div>

                                        <div className="grid gap-0 border-b border-slate-300 md:grid-cols-2">
                                            <ReviewItem
                                                label="Highest Qualification"
                                                value={
                                                    formData.qualification ||
                                                    "Not provided"
                                                }
                                            />

                                            <ReviewItem
                                                label="Institution"
                                                value={
                                                    formData.institution ||
                                                    "Not provided"
                                                }
                                            />

                                            <ReviewItem
                                                label="Current Position"
                                                value={
                                                    formData.position ||
                                                    "Not provided"
                                                }
                                            />

                                            <ReviewItem
                                                label="Current Employer"
                                                value={
                                                    formData.employer ||
                                                    "Not provided"
                                                }
                                            />
                                        </div>

                                        <div className="border-b border-slate-300 py-4">
                                            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
                                                Professional
                                                Experience
                                            </p>

                                            <p className="mt-2 whitespace-pre-line text-sm font-semibold leading-7 text-slate-700">
                                                {formData.experience ||
                                                    "Not provided"}
                                            </p>
                                        </div>

                                        <div className="py-5">
                                            <p className="text-xs font-black uppercase tracking-[0.16em] text-[#C8102E]">
                                                Total joining fees (only payable if approved)
                                            </p>

                                            <p className="mt-2 text-4xl font-black tracking-tight text-slate-950 sm:text-5xl">
                                                <span className="mr-2 text-lg text-slate-400">
                                                    KES
                                                </span>

                                                {membershipFees(selectedCategory).total.toLocaleString() ||
                                                    "0"}
                                            </p>

                                            <p className="mt-2 text-sm text-slate-600">Registration: KES {membershipFees(selectedCategory).registration.toLocaleString()} · Annual membership: KES {membershipFees(selectedCategory).annual.toLocaleString()}</p>
                                            <p className="mt-3 max-w-2xl text-sm font-medium leading-7 text-slate-600">
                                                {isFreeCategory
                                                    ? "This category does not require online payment. Complete the application to submit it for Secretariat review."
                                                    : "No payment is needed now. The Secretariat will review your application and send payment instructions if approved."}
                                            </p>

                                            {!isFreeCategory ? (
                                                <div className="mt-4 flex items-center gap-3 border-l-4 border-[#C8102E] bg-slate-50 px-4 py-3">
                                                    <LockKeyhole className="h-5 w-5 shrink-0 text-[#C8102E]" />

                                                    <p className="text-sm font-semibold text-slate-600">
                                                        Payment will be handled securely after your application has been approved.
                                                    </p>
                                                </div>
                                            ) : null}
                                        </div>
                                    </div>

                                    {/* =================================
                                        DATA PROTECTION CONSENT
                                    ================================= */}
                                    <div
                                        className={[
                                            "mt-6 border p-5 transition",
                                            formData.dataProtectionConsent
                                                ? "border-emerald-300 bg-emerald-50"
                                                : "border-slate-300 bg-slate-50",
                                        ].join(
                                            " ",
                                        )}
                                    >
                                        <div className="flex items-start gap-4">
                                            <input
                                                id="dataProtectionConsent"
                                                name="dataProtectionConsent"
                                                type="checkbox"
                                                checked={
                                                    formData.dataProtectionConsent
                                                }
                                                onChange={(
                                                    event,
                                                ) =>
                                                    updateField(
                                                        "dataProtectionConsent",
                                                        event
                                                            .target
                                                            .checked,
                                                    )
                                                }
                                                className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-[#C8102E]"
                                            />

                                            <div>
                                                <label
                                                    htmlFor="dataProtectionConsent"
                                                    className="cursor-pointer text-sm font-black text-slate-950"
                                                >
                                                    Data
                                                    Protection
                                                    Consent
                                                </label>

                                                <p className="mt-2 text-sm font-medium leading-6 text-slate-600">
                                                    I consent to
                                                    the Association
                                                    of Hotel
                                                    Professionals
                                                    Kenya
                                                    collecting,
                                                    processing and
                                                    storing the
                                                    personal
                                                    information
                                                    and supporting
                                                    documents
                                                    provided in
                                                    this
                                                    application
                                                    for membership
                                                    administration,
                                                    verification,
                                                    communication
                                                    and related
                                                    association
                                                    services, in
                                                    accordance
                                                    with
                                                    applicable
                                                    data
                                                    protection
                                                    requirements.
                                                </p>

                                                <p
                                                    className={[
                                                        "mt-3 text-xs font-black uppercase tracking-wide",
                                                        formData.dataProtectionConsent
                                                            ? "text-emerald-700"
                                                            : "text-[#C8102E]",
                                                    ].join(
                                                        " ",
                                                    )}
                                                >
                                                    {formData.dataProtectionConsent
                                                        ? "Consent provided"
                                                        : "Required before submission"}
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    <PrimaryButton
                                        loading={paying}
                                        disabled={!formData.dataProtectionConsent}
                                        onClick={handleSubmitApplication}
                                        icon={<CheckCircle2 />}
                                        idleLabel="Submit Application for Review"
                                        loadingLabel="Submitting application..."
                                    />
                                </StepCard>
                            ) : null}

                            {/* =========================================
                                NAVIGATION
                            ========================================= */}
                            <div className="mt-5 flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                                <button
                                    type="button"
                                    onClick={
                                        previousStep
                                    }
                                    disabled={
                                        step === 0 ||
                                        saving ||
                                        paying
                                    }
                                    className="group inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 border border-slate-300 bg-white px-5 text-sm font-black text-slate-700 transition duration-200 hover:-translate-y-0.5 hover:border-[#C8102E] hover:text-[#C8102E] disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />

                                    Previous Step
                                </button>

                                <button type="button" onClick={saveAndExit} disabled={saving || paying}
                                    className="min-h-11 border border-slate-900 bg-white px-5 text-sm font-black text-slate-900 disabled:opacity-50">
                                    {saving ? "Saving..." : "Save and Exit"}
                                </button>

                                {step <
                                    steps.length -
                                    1 ? (
                                    <button
                                        type="button"
                                        onClick={
                                            nextStep
                                        }
                                        disabled={
                                            saving ||
                                            paying
                                        }
                                        className="group inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 bg-[#C8102E] px-6 text-sm font-black text-white transition duration-200 hover:-translate-y-0.5 hover:bg-red-800 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        {saving
                                            ? "Saving application..."
                                            : "Save and Continue"}

                                        {!saving ? (
                                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                                        ) : null}
                                    </button>
                                ) : null}
                            </div>
                        </section>

                        {savedInfo && <p role="status" className="mt-3 text-sm font-semibold text-emerald-700">{savedInfo}</p>}

                        {/* =============================================
                            SIDEBAR
                        ============================================= */}
                        <aside className="space-y-5 lg:sticky lg:top-28">
                            <ApplicationSummary
                                formData={
                                    formData
                                }
                                selectedCategory={
                                    selectedCategory
                                }
                            />

                            <ApplicationChecklist
                                formData={
                                    formData
                                }
                                files={
                                    files
                                }
                            />

                            <section className="border-t-4 border-[#C8102E] bg-slate-950 p-5 text-white">
                                <ShieldCheck className="h-6 w-6 text-red-300" />

                                <h2 className="mt-2 text-xl font-black">
                                    Need Assistance?
                                </h2>

                                <p className="mt-2 text-sm font-medium leading-6 text-slate-300">
                                    Contact the AHPK
                                    Secretariat for help
                                    selecting a category
                                    or completing your
                                    application.
                                </p>

                                <a
                                    href="/contact"
                                    className="group mt-4 inline-flex items-center gap-2 text-sm font-black text-red-300 transition hover:text-white"
                                >
                                    Contact Secretariat

                                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                                </a>
                            </section>
                        </aside>
                    </div>
                </div>
            </section>
        </main>
    );
}

/* =========================================================
   APPLICATION PROGRESS
========================================================= */

function ApplicationProgress({
    step,
    progress,
    onNavigate,
}: {
    step: number;
    progress: number;
    onNavigate: (index: number) => void;
}) {
    return (
        <section aria-label="Application progress" className="border-y border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <p className="text-sm font-black text-slate-900">
                    Step {step + 1} of {steps.length}: {steps[step]}
                </p>
                <p className="text-sm font-black tabular-nums text-[#C8102E]">{progress}% complete</p>
            </div>
            <div className="h-1 bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Application completion">
                <div className="h-full bg-[#C8102E] transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
            <div className="grid grid-cols-2 gap-1 py-2 sm:grid-cols-4">
                {steps.map((item, index) => {
                    const current = index === step;
                    const complete = index < step;
                    const canNavigate = index <= step;
                    return (
                        <button
                            key={item}
                            type="button"
                            disabled={!canNavigate}
                            aria-current={current ? "step" : undefined}
                            onClick={() => { if (canNavigate) onNavigate(index); }}
                            className={`flex min-h-10 items-center gap-2 rounded-sm px-2 py-2 text-left text-xs font-bold transition sm:text-sm ${current ? "bg-red-50 text-[#C8102E]" : "text-slate-600 hover:bg-slate-50"} ${canNavigate ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}
                        >
                            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${current ? "bg-[#C8102E] text-white" : complete ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-500"}`}>
                                {complete ? <Check className="h-3.5 w-3.5" /> : index + 1}
                            </span>
                            <span>{item}</span>
                        </button>
                    );
                })}
            </div>
        </section>
    );
}

/* =========================================================
   HERO STAT
========================================================= */

/* =========================================================
   STEP CARD
========================================================= */

function StepCard({
    icon,
    eyebrow: _eyebrow,
    title,
    subtitle,
    children,
}: {
    icon: ReactNode;
    eyebrow: string;
    title: string;
    subtitle: string;
    children: ReactNode;
}) {
    return (
        <div>
            <div className="border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#C8102E] text-white [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
                    <h2 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl">{title}</h2>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-600">{subtitle}</p>
            </div>
            <div className="mt-4">{children}</div>
        </div>
    );
}

/* =========================================================
   SECTION HEADING
========================================================= */

function SectionHeading({
    eyebrow: _eyebrow,
    title,
    description,
}: {
    eyebrow: string;
    title: string;
    description: string;
}) {
    return (
        <div className="border-b border-slate-200 pb-2">
            <h3 className="text-base font-black text-slate-950">{title}</h3>
            <p className="mt-0.5 text-xs leading-5 text-slate-500 sm:text-sm">{description}</p>
        </div>
    );
}

/* =========================================================
   INPUT
========================================================= */

function Input({
    name,
    label,
    type = "text",
    value,
    onChange,
    min,
    placeholder,
    autoComplete,
    icon,
}: {
    name: string;
    label: string;
    type?: string;
    value: string;
    min?: string;
    placeholder?: string;
    autoComplete?: string;
    icon?: ReactNode;
    onChange: (
        value: string,
    ) => void;
}) {
    return (
        <div>
            <Label
                htmlFor={name}
                text={`${label} *`}
            />

            <div className="relative mt-1.5">
                {icon ? (
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 [&>svg]:h-4 [&>svg]:w-4">
                        {icon}
                    </span>
                ) : null}

                <input
                    id={name}
                    name={name}
                    type={type}
                    min={min}
                    required
                    value={value}
                    placeholder={
                        placeholder
                    }
                    autoComplete={
                        autoComplete
                    }
                    onChange={(
                        event,
                    ) =>
                        onChange(
                            event
                                .target
                                .value,
                        )
                    }
                    className={[
                        "min-h-11 w-full border border-slate-300 bg-white py-2.5 pr-4 text-sm font-semibold text-slate-800 outline-none transition",

                        icon
                            ? "pl-11"
                            : "pl-4",

                        "placeholder:font-medium placeholder:text-slate-400",
                        "hover:border-slate-400",
                        "focus:border-[#C8102E] focus:ring-2 focus:ring-red-100",
                    ].join(
                        " ",
                    )}
                />
            </div>
        </div>
    );
}

/* =========================================================
   FILE INPUT
========================================================= */

function FileInput({
    name,
    label,
    description,
    icon,
    file,
    onChange,
}: {
    name: string;
    label: string;
    description: string;
    icon: ReactNode;
    file: File | null;
    onChange: (
        file: File | null,
    ) => void;
}) {
    return (
        <label
            htmlFor={name}
            className={[
                "group block cursor-pointer py-3 transition",

                file
                    ? "bg-emerald-50/50"
                    : "hover:bg-red-50/50",
            ].join(
                " ",
            )}
        >
            <div className="grid gap-4 sm:grid-cols-[46px_minmax(0,1fr)_auto] sm:items-center">
                <span
                    className={[
                        "flex h-10 w-10 items-center justify-center [&>svg]:h-5 [&>svg]:w-5",

                        file
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-950 text-white transition group-hover:bg-[#C8102E]",
                    ].join(
                        " ",
                    )}
                >
                    {file ? (
                        <CheckCircle2 />
                    ) : (
                        icon
                    )}
                </span>

                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-black text-slate-950">
                            {label}
                        </p>

                        <span
                            className={[
                                "px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.1em]",

                                file
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-800",
                            ].join(
                                " ",
                            )}
                        >
                            {file
                                ? "Selected"
                                : "Required"}
                        </span>
                    </div>

                    <p className="mt-1 text-xs font-medium leading-5 text-slate-500">
                        {description}
                    </p>

                    {file ? (
                        <p className="mt-1 truncate text-xs font-bold text-emerald-700">
                            {file.name}
                        </p>
                    ) : (
                        <p className="mt-1 text-xs font-bold text-[#C8102E]">
                            PDF, JPG or
                            PNG
                        </p>
                    )}
                </div>

                <span className="inline-flex min-h-10 items-center justify-center gap-2 border border-slate-300 bg-white px-4 text-xs font-black text-slate-700 transition group-hover:border-[#C8102E] group-hover:text-[#C8102E]">
                    <UploadCloud className="h-4 w-4" />

                    {file
                        ? "Replace"
                        : "Choose File"}
                </span>
            </div>

            <input
                id={name}
                name={name}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(
                    event,
                ) =>
                    onChange(
                        event.target
                            .files?.[0] ||
                        null,
                    )
                }
                className="sr-only"
            />
        </label>
    );
}

/* =========================================================
   PRIMARY BUTTON
========================================================= */

function PrimaryButton({
    loading,
    disabled = false,
    onClick,
    icon,
    idleLabel,
    loadingLabel,
}: {
    loading: boolean;
    disabled?: boolean;
    onClick: () => void;
    icon: ReactNode;
    idleLabel: string;
    loadingLabel: string;
}) {
    return (
        <button
            type="button"
            disabled={
                loading ||
                disabled
            }
            onClick={onClick}
            className="group mt-5 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 bg-[#C8102E] px-6 text-sm font-black text-white transition duration-200 hover:-translate-y-0.5 hover:bg-red-800 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
        >
            <span className="[&>svg]:h-5 [&>svg]:w-5">
                {icon}
            </span>

            {loading
                ? loadingLabel
                : idleLabel}
        </button>
    );
}

/* =========================================================
   APPLICATION SUMMARY
========================================================= */

function ApplicationSummary({
    formData,
    selectedCategory,
}: {
    formData: {
        fullName: string;
        email: string;
        phone: string;

        categoryId: string;

        qualification: string;
        institution: string;

        position: string;
        employer: string;

        experience: string;

        dataProtectionConsent: boolean;
    };

    selectedCategory:
    | Category
    | undefined;
}) {
    return (
        <section className="border-t-4 border-[#C8102E]">
            <div className="border-b border-slate-300 py-3">
                <h2 className="text-lg font-black text-slate-950">Application Summary</h2>
            </div>

            <div className="divide-y divide-slate-300 border-b border-slate-300">
                <SummaryItem
                    label="Applicant"
                    value={
                        formData.fullName ||
                        "Not provided"
                    }
                />

                <SummaryItem
                    label="Email"
                    value={
                        formData.email ||
                        "Not provided"
                    }
                />

                <SummaryItem
                    label="Phone"
                    value={
                        formData.phone ||
                        "Not provided"
                    }
                />

                <SummaryItem
                    label="Membership category"
                    value={
                        selectedCategory?.name ||
                        "Not selected"
                    }
                />

                <SummaryItem
                    label="Qualification"
                    value={
                        formData.qualification ||
                        "Not provided"
                    }
                />

                <SummaryItem
                    label="Institution"
                    value={
                        formData.institution ||
                        "Not provided"
                    }
                />

                <SummaryItem
                    label="Current Position"
                    value={
                        formData.position ||
                        "Not provided"
                    }
                />

                <SummaryItem
                    label="Current Employer"
                    value={
                        formData.employer ||
                        "Not provided"
                    }
                />

                <SummaryItem
                    label="Data Protection Consent"
                    value={
                        formData.dataProtectionConsent
                            ? "Provided"
                            : "Not provided"
                    }
                />

                <SummaryItem
                    label="Total joining fees"
                    value={
                        selectedCategory
                            ? `KES ${membershipFees(selectedCategory).total.toLocaleString()}`
                            : "KES 0"
                    }
                    highlight
                />
            </div>
        </section>
    );
}

/* =========================================================
   APPLICATION CHECKLIST
========================================================= */

function ApplicationChecklist({
    formData,
    files,
}: {
    formData: {
        fullName: string;
        email: string;
        phone: string;
        idNumber: string;

        categoryId: string;

        qualification: string;
        institution: string;

        position: string;
        employer: string;

        experience: string;

        dataProtectionConsent: boolean;
    };

    files: {
        idDocument: File | null;
        qualificationDoc: File | null;
        cvDocument: File | null;
    };
}) {
    return (
        <section className="border-t-4 border-slate-950 bg-slate-50 p-4">
            <FileCheck2 className="h-6 w-6 text-[#C8102E]" />

            <h2 className="mt-2 text-lg font-black text-slate-950">Application Checklist</h2>

            <div className="mt-4 divide-y divide-slate-300 border-y border-slate-300">
                <ChecklistItem
                    text="Personal information"
                    checked={Boolean(
                        formData.fullName &&
                        formData.email &&
                        formData.phone &&
                        formData.idNumber,
                    )}
                />

                <ChecklistItem
                    text="Membership category"
                    checked={Boolean(
                        formData.categoryId,
                    )}
                />

                <ChecklistItem
                    text="Education details"
                    checked={Boolean(
                        formData.qualification &&
                        formData.institution,
                    )}
                />

                <ChecklistItem
                    text="Current employment"
                    checked={Boolean(
                        formData.position &&
                        formData.employer,
                    )}
                />

                <ChecklistItem
                    text="Professional experience"
                    checked={Boolean(
                        formData.experience,
                    )}
                />

                <ChecklistItem
                    text="Required documents"
                    checked={Boolean(
                        files.idDocument &&
                        files.qualificationDoc &&
                        files.cvDocument,
                    )}
                />

                <ChecklistItem
                    text="Data protection consent"
                    checked={
                        formData.dataProtectionConsent
                    }
                />
            </div>
        </section>
    );
}

/* =========================================================
   REVIEW ITEM
========================================================= */

function ReviewItem({
    label,
    value,
}: {
    label: string;
    value: string;
}) {
    return (
        <div className="border-b border-slate-200 py-2.5 md:border-r md:px-4 md:first:pl-0 md:last:border-r-0">
            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">
                {label}
            </p>

            <p className="mt-1 break-words text-sm font-black leading-6 text-slate-900">
                {value}
            </p>
        </div>
    );
}

/* =========================================================
   SUMMARY ITEM
========================================================= */

function SummaryItem({
    label,
    value,
    highlight = false,
}: {
    label: string;
    value: string;
    highlight?: boolean;
}) {
    return (
        <div className="py-3">
            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">
                {label}
            </p>

            <p
                className={[
                    "mt-1 break-words text-sm font-black leading-6",

                    highlight
                        ? "text-[#C8102E]"
                        : "text-slate-900",
                ].join(
                    " ",
                )}
            >
                {value}
            </p>
        </div>
    );
}

/* =========================================================
   CHECKLIST ITEM
========================================================= */

function ChecklistItem({
    text,
    checked,
}: {
    text: string;
    checked: boolean;
}) {
    return (
        <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-3">
                <span
                    className={[
                        "flex h-8 w-8 items-center justify-center",

                        checked
                            ? "bg-emerald-600 text-white"
                            : "border border-slate-300 bg-white text-slate-300",
                    ].join(
                        " ",
                    )}
                >
                    {checked ? (
                        <Check className="h-4 w-4" />
                    ) : (
                        <Circle className="h-4 w-4" />
                    )}
                </span>

                <span className="text-sm font-bold text-slate-700">
                    {text}
                </span>
            </div>

            <span
                className={[
                    "text-[10px] font-black uppercase tracking-[0.1em]",

                    checked
                        ? "text-emerald-700"
                        : "text-slate-400",
                ].join(
                    " ",
                )}
            >
                {checked
                    ? "Complete"
                    : "Pending"}
            </span>
        </div>
    );
}

/* =========================================================
   LABEL
========================================================= */

function Label({
    htmlFor,
    text,
}: {
    htmlFor: string;
    text: string;
}) {
    return (
        <label
            htmlFor={htmlFor}
            className="block text-sm font-black text-slate-800"
        >
            {text}
        </label>
    );
}
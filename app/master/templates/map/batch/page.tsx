import Link from "next/link";
import { ArrowLeft, FileText, Save } from "lucide-react";
import "../../master-templates.css";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { extractPdfFieldsServer } from "@/lib/pdf/extractFieldsServer";

export default async function BatchMappingPage(props: {
  searchParams?: Promise<{ paths?: string }>;
}) {
  const params = await props.searchParams;
  const raw = params?.paths;

  if (!raw) {
    return (
      <div className="p-10">
        <h1 className="text-2xl font-bold">No Templates Provided</h1>
        <p className="mt-4 text-[var(--text-color)]">
          No template paths were passed to this batch mapping page.
        </p>
      </div>
    );
  }

  const paths = raw
    .split(",")
    .map((p) => decodeURIComponent(p.trim()))
    .filter(Boolean);

  if (paths.length === 0) {
    return (
      <div className="p-10">
        <h1 className="text-2xl font-bold">Invalid Template List</h1>
      </div>
    );
  }

  const templates = [];

  for (const path of paths) {
    let template = await prisma.formTemplate.findFirst({
      where: { path },
    });

    if (!template) {
      template = await prisma.formTemplate.create({
        data: {
          name: path.split("/").pop() || "Untitled",
          path,
          storagePath: path,
          county: "",
          municipality: "",
          formType: "",
          description: "",
          fieldNames: [],
          mapping: {},
        },
      });
    }

    templates.push(template);
  }

  const templateData = [];

  for (const template of templates) {
    const isCompanyTemplate = template.path.includes("/documents/");
    const bucket = isCompanyTemplate ? "companies" : "templates";

    let fields: string[] = [];

    try {
      fields = await extractPdfFieldsServer(bucket, template.path);

      await prisma.formTemplate.update({
        where: { id: template.id },
        data: { fieldNames: fields },
      });
    } catch (err) {
      console.error("PDF extraction failed for:", template.path, err);
      fields = [];
    }

    templateData.push({
      id: template.id,
      path: template.path,
      name: template.name,
      fields,
    });
  }

  return (
    <div className="mt-page">
      <section className="master-hero mt-hero">
        <div className="master-hero-content mt-hero-layout">
          <div>
            <p className="master-eyebrow">Templates</p>
            <h1>Batch Template Mapping</h1>
            <p>Review fields and map your uploaded templates in one place.</p>
            <span className="master-hero-underline" aria-hidden="true" />
          </div>
          <Link href="/master/templates" className="mt-outline-button mt-back-button">
            <ArrowLeft size={18} /> Back to Templates
          </Link>
        </div>
      </section>

      <form action={saveBatchMappings} className="mt-content mt-mapping-form">
        <input
          type="hidden"
          name="templateIds"
          value={templates.map((template) => template.id).join(",")}
        />

        <p className="mt-mapping-instructions">
          Map all uploaded templates in one batch. When finished, click
          <strong> Save All Mappings</strong>.
        </p>

        {templateData.map((template) => (
          <section key={template.id} className="mt-section mt-mapping-card">
            <div className="mt-section-head">
              <div className="mt-section-heading">
                <span className="mt-section-icon"><FileText size={23} /></span>
                <div>
                  <h2>{template.name}</h2>
                  <p className="mt-path-label">{template.path}</p>
                </div>
              </div>
              <span className="mt-folder-count">
                {template.fields.length} {template.fields.length === 1 ? "field" : "fields"}
              </span>
            </div>

            <div className="mt-mapping-fields">
              {template.fields.length === 0 ? (
                <p className="mt-mapping-empty">No fields detected in this PDF.</p>
              ) : (
                <div className="mt-table-scroll">
                  <table className="mt-mapping-table">
                    <thead>
                      <tr>
                        <th scope="col">PDF Field</th>
                        <th scope="col">Map To</th>
                      </tr>
                    </thead>
                    <tbody>
                      {template.fields.map((field) => (
                        <tr key={field}>
                          <td>{field}</td>
                          <td>
                            <input
                              className="mt-mapping-input"
                              name={`map_${template.id}_${field}`}
                              placeholder="job.customerName, company.phone, etc."
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        ))}

        <div className="mt-save-bar">
          <Link href="/master/templates" className="mt-outline-button">Cancel</Link>
          <button type="submit" className="mt-primary-button">
            <Save size={18} /> Save All Mappings
          </button>
        </div>
      </form>
    </div>
  );
}

async function saveBatchMappings(formData: FormData) {
  "use server";

  const templateIds = (formData.get("templateIds") as string)
    .split(",")
    .map((id) => id.trim());

  for (const templateId of templateIds) {
    const template = await prisma.formTemplate.findUnique({
      where: { id: templateId },
    });

    if (!template) continue;

    const fieldNames = template.fieldNames as string[];

    const mappings = fieldNames
      .map((field) => {
        const key = `map_${templateId}_${field}`;
        const mappedTo = formData.get(key) as string | null;
        if (!mappedTo) return null;

        return {
          templateId,
          pdfFieldName: field,
          mappedTo,
        };
      })
      .filter(Boolean) as {
      templateId: string;
      pdfFieldName: string;
      mappedTo: string;
    }[];

    await prisma.formFieldMapping.deleteMany({
      where: { templateId },
    });

    if (mappings.length > 0) {
      await prisma.formFieldMapping.createMany({
        data: mappings,
      });
    }
  }

  redirect("/master/templates");
}

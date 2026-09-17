import { updateLanguageSchema, updateLanguageVersionSchema } from "../validators/languageValidators";
import { updateProblemSchema } from "../validators/problemValidators";

describe("PATCH validation", () => {
  const params = { id: "test" };

  it("preserves visibility, tags and limits when renaming a problem", () => {
    const body = { title: "New title" };
    expect(updateProblemSchema.parse({ params, body }).body).toEqual(body);
  });

  it("preserves inactive languages and version settings when renaming", () => {
    const body = { displayName: "New language" };
    expect(updateLanguageSchema.parse({ params, body }).body).toEqual(body);
    const version = { label: "New version" };
    expect(updateLanguageVersionSchema.parse({ params, body: version }).body).toEqual(version);
  });
});

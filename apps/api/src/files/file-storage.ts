export interface SavedFile {
  key: string;
}

export abstract class FileStorage {
  abstract save(input: { bytes: Buffer; contentType: string }): Promise<SavedFile>;
  abstract pathFor(key: string): string;
  abstract delete(key: string): Promise<void>;
}

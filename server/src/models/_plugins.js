/** Shared JSON transform: expose `id`, hide internals. */
export function applyJson(schema, hide = []) {
  schema.set("toJSON", {
    virtuals: false,
    transform: (_doc, ret) => {
      ret.id = ret._id.toString();
      delete ret._id; delete ret.__v;
      for (const key of hide) delete ret[key];
      return ret;
    },
  });
}

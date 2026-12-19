"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.schemaContainsFileField = exports.instanceofZodFormDataFile = exports.isSchemaOptional = exports.coerceSchema = exports.instanceofZodTypeCoercible = exports.zodSupportsCoerce = exports.instanceofZodTypeLikeString = exports.unwrapZodType = exports.instanceofZodTypeLikeVoid = exports.instanceofZodTypeObject = exports.instanceofZodTypeOptional = exports.instanceofZodTypeKind = exports.instanceofZodType = void 0;
const zod_1 = require("zod");
const instanceofZodType = (type) => {
    var _a, _b;
    return !!((_b = (_a = type === null || type === void 0 ? void 0 : type._zod) === null || _a === void 0 ? void 0 : _a.def) === null || _b === void 0 ? void 0 : _b.type);
};
exports.instanceofZodType = instanceofZodType;
const instanceofZodTypeKind = (type, zodTypeKind) => {
    var _a, _b;
    return ((_b = (_a = type === null || type === void 0 ? void 0 : type._zod) === null || _a === void 0 ? void 0 : _a.def) === null || _b === void 0 ? void 0 : _b.type) === zodTypeKind;
};
exports.instanceofZodTypeKind = instanceofZodTypeKind;
const instanceofZodTypeOptional = (type) => {
    return (0, exports.instanceofZodTypeKind)(type, 'optional');
};
exports.instanceofZodTypeOptional = instanceofZodTypeOptional;
const instanceofZodTypeObject = (type) => {
    return (0, exports.instanceofZodTypeKind)(type, 'object');
};
exports.instanceofZodTypeObject = instanceofZodTypeObject;
const instanceofZodTypeLikeVoid = (type) => {
    return ((0, exports.instanceofZodTypeKind)(type, 'void') ||
        (0, exports.instanceofZodTypeKind)(type, 'undefined') ||
        (0, exports.instanceofZodTypeKind)(type, 'never'));
};
exports.instanceofZodTypeLikeVoid = instanceofZodTypeLikeVoid;
const unwrapZodType = (type, unwrapPreprocess) => {
    // TODO: Allow parsing array query params
    if ((0, exports.instanceofZodTypeKind)(type, 'array')) {
        return (0, exports.unwrapZodType)(type.element, unwrapPreprocess);
    }
    if ((0, exports.instanceofZodTypeKind)(type, 'enum')) {
        return (0, exports.unwrapZodType)(zod_1.z.string(), unwrapPreprocess);
    }
    if ((0, exports.instanceofZodTypeKind)(type, 'nullable')) {
        return (0, exports.unwrapZodType)(type.unwrap(), unwrapPreprocess);
    }
    if ((0, exports.instanceofZodTypeKind)(type, 'optional')) {
        return (0, exports.unwrapZodType)(type.unwrap(), unwrapPreprocess);
    }
    if ((0, exports.instanceofZodTypeKind)(type, 'default')) {
        return (0, exports.unwrapZodType)(type.unwrap(), unwrapPreprocess);
    }
    if ((0, exports.instanceofZodTypeKind)(type, 'lazy')) {
        return (0, exports.unwrapZodType)(type.def.getter(), unwrapPreprocess);
    }
    if ((0, exports.instanceofZodTypeKind)(type, 'pipe') && unwrapPreprocess) {
        return (0, exports.unwrapZodType)(type.def.out, unwrapPreprocess);
    }
    return type;
};
exports.unwrapZodType = unwrapZodType;
const instanceofZodTypeLikeString = (_type) => {
    const type = (0, exports.unwrapZodType)(_type, false);
    if ((0, exports.instanceofZodTypeKind)(type, 'pipe')) {
        return true;
    }
    // TODO improve this
    if ((0, exports.instanceofZodTypeKind)(type, 'union')) {
        return !type._def.options.some((option) => !(0, exports.instanceofZodTypeLikeString)(option));
    }
    if ((0, exports.instanceofZodTypeKind)(type, 'intersection')) {
        return ((0, exports.instanceofZodTypeLikeString)(type.def.left) &&
            (0, exports.instanceofZodTypeLikeString)(type.def.right));
    }
    if ((0, exports.instanceofZodTypeKind)(type, 'literal')) {
        return typeof type.value === 'string';
    }
    if ((0, exports.instanceofZodTypeKind)(type, 'enum')) {
        return !Object.values(type.enum).some((value) => typeof value === 'number');
    }
    return (0, exports.instanceofZodTypeKind)(type, 'string');
};
exports.instanceofZodTypeLikeString = instanceofZodTypeLikeString;
exports.zodSupportsCoerce = 'coerce' in zod_1.z;
const instanceofZodTypeCoercible = (_type) => {
    const type = (0, exports.unwrapZodType)(_type, false);
    return ((0, exports.instanceofZodTypeKind)(type, 'number') ||
        (0, exports.instanceofZodTypeKind)(type, 'boolean') ||
        (0, exports.instanceofZodTypeKind)(type, 'bigint') ||
        (0, exports.instanceofZodTypeKind)(type, 'date'));
};
exports.instanceofZodTypeCoercible = instanceofZodTypeCoercible;
const coerceSchema = (schema) => {
    Object.values(schema.shape).forEach((shapeSchema) => {
        const unwrappedShapeSchema = (0, exports.unwrapZodType)(shapeSchema, false);
        if ((0, exports.instanceofZodTypeCoercible)(unwrappedShapeSchema))
            unwrappedShapeSchema._def.coerce = true;
        else if ((0, exports.instanceofZodTypeObject)(unwrappedShapeSchema))
            (0, exports.coerceSchema)(unwrappedShapeSchema);
    });
};
exports.coerceSchema = coerceSchema;
/**
 * Safely check if a schema is optional without triggering parse/preprocessing.
 * Important for zod-form-data schemas where isOptional()/safeParse() would trigger form parsing.
 */
const isSchemaOptional = (schema) => {
    if ((0, exports.instanceofZodTypeKind)(schema, 'optional'))
        return true;
    if ((0, exports.instanceofZodTypeKind)(schema, 'nullable'))
        return true;
    if ((0, exports.instanceofZodTypeKind)(schema, 'default'))
        return true;
    if ((0, exports.instanceofZodTypeKind)(schema, 'pipe')) {
        return (0, exports.isSchemaOptional)(schema.def.out);
    }
    // Zod v3 compat: check ZodEffects inner schema
    const def = schema === null || schema === void 0 ? void 0 : schema._def;
    if ((def === null || def === void 0 ? void 0 : def.typeName) === 'ZodEffects') {
        return (0, exports.isSchemaOptional)(def.schema);
    }
    return false;
};
exports.isSchemaOptional = isSchemaOptional;
/**
 * Detect if a schema is a zod-form-data file field (zfd.file()).
 * In Zod v4, zfd.file() creates: pipe(transform → custom) where custom validates instanceof File/Blob.
 */
const instanceofZodFormDataFile = (_type) => {
    var _a, _b, _c, _d, _e, _f, _g;
    const type = (0, exports.unwrapZodType)(_type, false);
    // Zod v4: pipe(transform → custom) pattern from zfd.file()
    if ((0, exports.instanceofZodTypeKind)(type, 'pipe')) {
        const out = type.def.out;
        if ((0, exports.instanceofZodTypeKind)(out, 'custom'))
            return true;
        if ((0, exports.instanceofZodTypeKind)(out, 'any'))
            return true;
        return (0, exports.instanceofZodFormDataFile)(out);
    }
    // Zod v3 compat: ZodEffects(preprocess) -> ZodEffects(refinement) -> ZodAny
    const def = type === null || type === void 0 ? void 0 : type._def;
    if ((def === null || def === void 0 ? void 0 : def.typeName) === 'ZodEffects' && ((_a = def.effect) === null || _a === void 0 ? void 0 : _a.type) === 'preprocess') {
        const inner = def.schema;
        if (((_b = inner === null || inner === void 0 ? void 0 : inner._def) === null || _b === void 0 ? void 0 : _b.typeName) === 'ZodEffects' && ((_c = inner._def.effect) === null || _c === void 0 ? void 0 : _c.type) === 'refinement') {
            if (((_e = (_d = inner._def.schema) === null || _d === void 0 ? void 0 : _d._def) === null || _e === void 0 ? void 0 : _e.typeName) === 'ZodAny')
                return true;
        }
        if (((_f = inner === null || inner === void 0 ? void 0 : inner._def) === null || _f === void 0 ? void 0 : _f.typeName) === 'ZodAny')
            return true;
        if (((_g = inner === null || inner === void 0 ? void 0 : inner._def) === null || _g === void 0 ? void 0 : _g.typeName) === 'ZodUnion') {
            return inner._def.options.some((opt) => (0, exports.instanceofZodFormDataFile)(opt));
        }
    }
    return false;
};
exports.instanceofZodFormDataFile = instanceofZodFormDataFile;
/** Check if an object schema contains any file fields */
const schemaContainsFileField = (type) => {
    const unwrapped = (0, exports.unwrapZodType)(type, true);
    if (!(0, exports.instanceofZodTypeObject)(unwrapped))
        return false;
    return Object.values(unwrapped.shape).some((fieldSchema) => {
        const field = fieldSchema;
        return (0, exports.instanceofZodFormDataFile)(field) || (0, exports.instanceofZodFormDataFile)((0, exports.unwrapZodType)(field, false));
    });
};
exports.schemaContainsFileField = schemaContainsFileField;
//# sourceMappingURL=zod.js.map
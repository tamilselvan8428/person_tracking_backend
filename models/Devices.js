const mongoose = require('mongoose');
const Schema = mongoose.Schema;


const DeviceSchema = new Schema({
name: { type: String, required: true },
identifier: { type: String, required: true, unique: true },
owner: { type: Schema.Types.ObjectId, ref: 'User' }, // optional owner/viewer
meta: { type: Schema.Types.Mixed },
createdAt: { type: Date, default: Date.now }
});


module.exports = mongoose.model('Device', DeviceSchema);    
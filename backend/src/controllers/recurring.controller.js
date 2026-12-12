/**
 * LT #398–#403 — a client's schedule for one recurring service.
 *
 * PUT /api/portal/users/:uid/recurring { serviceKey, frequency | null }
 * Switches the client's matters of that service on ('monthly' / 'quarterly';
 * a service with a fixed frequency ignores the choice) or off (null). GST is a
 * recurring service too: this sets the same `gstReturnFrequency` the client
 * form's GST field sets. Admin / manager.
 */
import { db } from '../config/firebase.js';
import { logger } from '../config/logger.js';
import { familyForServiceKey, recurringFamilies, setSubscription, subscriptionOf } from '../services/recurringFamilies.service.js';

export async function setClientRecurring(req, res) {
  try {
    const { uid } = req.params;
    const { serviceKey, frequency } = req.body;
    const family = await familyForServiceKey(serviceKey, await recurringFamilies());
    if (!family) return res.status(400).json({ message: 'This service does not repeat on a schedule.' });
    const snap = await db.collection('users').doc(uid).get();
    if (!snap.exists || snap.data().role !== 'client') return res.status(404).json({ message: 'Client not found' });
    const changed = await setSubscription(uid, family, frequency, db);
    const after = (await db.collection('users').doc(uid).get()).data();
    logger.info({ uid, family: family.id, frequency, changed, actorUid: req.user.uid }, 'LT #398 client schedule changed');
    res.json({ serviceKey, family: family.id, schedule: subscriptionOf(after, family), changed });
  } catch (err) {
    logger.error({ err }, 'setClientRecurring error:');
    res.status(500).json({ message: 'Could not change the schedule. Please try again.' });
  }
}

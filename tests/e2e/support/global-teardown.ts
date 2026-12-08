import { cancelTestTemples, closeDb, wipePlayer } from './db'

// After the run: the accounts of the tests leave no trace in the development database (the
// ladder, the admin's list of accounts). A failed run can be read in its report.
export default async function globalTeardown() {
  await cancelTestTemples()
  for (let index = 1; index <= 8; index++) await wipePlayer(`90000010${index}`)
  await closeDb()
}

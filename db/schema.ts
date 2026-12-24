import {sqliteTable,text,integer} from 'drizzle-orm/sqlite-core'
export const staff=sqliteTable('staff',{
 username:text().unique(), recovery:text(),
 invite:text().unique(),invite_expires:integer(),
 email:text().primaryKey(), uid:text().unique(),name:text().notNull(),role:text().notNull(),
 active:integer().notNull().default(1), password:text(),version:integer().notNull().default(0),
 attempts:integer().notNull().default(0),until:integer().notNull().default(0)
})
export const sessions=sqliteTable('sessions',{
 token:text().primaryKey(),email:text().notNull().references(()=>staff.email),version:integer().notNull(),expires:integer().notNull()
})
export const ledger=sqliteTable('ledger',{
 seq:integer().primaryKey(),id:text().unique().notNull(),email:text().notNull().references(()=>staff.email),
 stamp:integer().notNull(),payload:text().notNull()
})
export const audit=sqliteTable('audit',{
 seq:integer().primaryKey(),stamp:integer().notNull(),actor:text().notNull(),action:text().notNull(),target:text().notNull()
})

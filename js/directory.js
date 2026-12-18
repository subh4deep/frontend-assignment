// Directory lookup helpers for people (initials -> name, role) and clients (name -> brands).

/**
 * Creates an immutable lookup directory from `data/people-and-clients.json`.
 */
export function createDirectory(raw = {}) {
  const people = Array.isArray(raw.people)
    ? raw.people.map((person) => Object.freeze({ ...person }))
    : [];
  const clients = Array.isArray(raw.clients)
    ? raw.clients.map((client) =>
        Object.freeze({
          name: client.name,
          brands: Object.freeze([...(client.brands || [])]),
        })
      )
    : [];

  const peopleByInitials = new Map(people.map((person) => [person.initials, person]));
  const clientsByName = new Map(clients.map((client) => [client.name, client]));

  function getPerson(initials) {
    return (
      peopleByInitials.get(initials) || {
        initials,
        name: initials,
        role: "Unassigned role",
      }
    );
  }

  function resolveOwners(initialsList = []) {
    return initialsList.map((initials) => getPerson(initials));
  }

  function formatOwnerNames(initialsList = []) {
    return resolveOwners(initialsList)
      .map((person) => person.name)
      .join(", ");
  }

  function getClient(clientName) {
    return (
      clientsByName.get(clientName) || {
        name: clientName,
        brands: [],
      }
    );
  }

  function getBrands(clientName) {
    return getClient(clientName).brands;
  }

  return Object.freeze({
    people: Object.freeze(people),
    clients: Object.freeze(clients),
    getPerson,
    resolveOwners,
    formatOwnerNames,
    getClient,
    getBrands,
  });
}
